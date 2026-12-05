/** Integration suite: all DDL/data live in an isolated schema inside a rolled-back transaction. */
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { runSimulation, publishRun, recalculateRun, deterministicId } from "../apps/web/src/lib/degrees/kpi-admin.mjs";
import { generateCatalog } from "./lib/degree-kpi-catalog.mjs";
import { prepareCatalogSimulation } from "./lib/degree-kpi-catalog.mjs";
import { previewPreviousCatalogDeletion,deletePreviousCatalog } from "./lib/degree-kpi-cleanup.mjs";
import { previewBefore2020Deletion,deleteBefore2020 } from "./lib/degree-kpi-retention.mjs";

const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
require("dotenv").config({ path: process.env.DEGREE_KPI_ENV_FILE ?? "apps/web/.env.local", quiet: true });
const db = require("postgres")(process.env.DATABASE_URL, { max: 1, connect_timeout: 5, onnotice: () => {} });
const schema = "kpi_test_" + randomUUID().replaceAll("-", "");
const rolledBack = new Error("EXPECTED_TEST_ROLLBACK");
let checks = 0;
try {
  await db.begin(async (tx) => {
    await tx.unsafe('CREATE SCHEMA "' + schema + '"');
    await tx.unsafe('SET LOCAL search_path TO "' + schema + '", public');
    await tx.unsafe(`CREATE TABLE degrees (id uuid PRIMARY KEY, name text NOT NULL);
      CREATE TABLE degree_offerings (id uuid PRIMARY KEY, degree_id uuid REFERENCES degrees(id));
      CREATE TABLE study_plans (id uuid PRIMARY KEY, degree_offering_id uuid REFERENCES degree_offerings(id), total_ects numeric(8,2), status text, implementation_year integer);
      CREATE TABLE synthetic_students (id uuid PRIMARY KEY, study_plan_id uuid NOT NULL REFERENCES study_plans(id),
        synthetic_code varchar(50) UNIQUE NOT NULL, admission_year integer NOT NULL, generator_version varchar(40) NOT NULL, created_at timestamptz NOT NULL DEFAULT now());`);
    for (const file of ["0007_degree-academic-kpis.sql", "0008_degree-kpi-value-integrity.sql"]) {
      const migration = await readFile(new URL("../apps/web/drizzle/" + file, import.meta.url), "utf8");
      for (const statement of migration.split("--> statement-breakpoint")) if (statement.trim()) {
        await tx.unsafe(statement.replaceAll('"public".', '"' + schema + '".'));
      }
    }
    await tx.unsafe(`CREATE TABLE synthetic_academic_results (id uuid PRIMARY KEY,student_id uuid REFERENCES synthetic_students(id));`);
    checks++;
    const offering = deterministicId("integration-offer"), plan = deterministicId("integration-plan");
    const degree = deterministicId("integration-degree");
    await tx`INSERT INTO degrees VALUES (${degree},'Integration degree')`;
    await tx`INSERT INTO degree_offerings (id,degree_id) VALUES (${offering},${degree})`;
    await tx`INSERT INTO study_plans (id,degree_offering_id,total_ects,status) VALUES (${plan},${offering},240,'official')`;
    const legacy = deterministicId("legacy");
    await tx`INSERT INTO synthetic_students (id,study_plan_id,synthetic_code,admission_year,generator_version) VALUES (${legacy},${plan},'legacy',2010,'legacy')`;
    await tx`INSERT INTO synthetic_academic_results VALUES (${deterministicId("legacy-result")},${legacy})`;
    // Administrative transactions become savepoints, keeping the outer rollback authoritative.
    const wrapped = new Proxy(tx, { get(target, prop) { return prop === "begin" ? (...args) => target.savepoint(typeof args[0]==="function"?args[0]:args[1]) : Reflect.get(target, prop); } });
    const config = { offerings: [{ offeringId: offering, studyPlanId: plan, degreeDurationYears: 4 }],
      cohortSize: 30, entryYears: [2016,2024], observationEndYear: 2025, minimumSamples: 2, randomSeed: 74 };
    const first = await runSimulation(wrapped, config);
    await tx`SET CONSTRAINTS ALL IMMEDIATE`; await tx`SET CONSTRAINTS ALL DEFERRED`; checks++;
    const [before] = await tx`SELECT count(*)::integer AS n FROM degree_kpi_snapshots`;
    const originalValues = await tx`SELECT id,numerator,denominator,value,status,followup_known,followup_eligible FROM degree_kpi_snapshots WHERE simulation_run_id=${first.runId} ORDER BY id`;
    const reused = await runSimulation(wrapped, config);
    assert.equal(reused.runId, first.runId); assert.equal(reused.reused, true); checks++;
    await publishRun(wrapped, first.runId);
    assert.equal((await tx`SELECT simulation_run_id FROM degree_kpi_publications`)[0].simulation_run_id, first.runId); checks++;
    const officialId = deterministicId("official");
    await tx`INSERT INTO degree_kpi_snapshots (id,offering_id,kpi_code,numerator,denominator,value,unit,sample_size,status,source_type,source_reference,formula_version,reference_year,observation_end_year,population)
      VALUES (${officialId},${offering},'performance',80,100,80,'percent',100,'available','official','Fixture oficial de prueba','official-test',2016,2025,'entry_year')`;
    const second = await runSimulation(wrapped, config, { tag: "second" });
    assert.notEqual(second.runId, first.runId);
    assert.equal((await tx`SELECT simulation_run_id FROM degree_kpi_publications`)[0].simulation_run_id, first.runId); checks++;
    await recalculateRun(wrapped, first.runId);
    assert.deepEqual(await tx`SELECT id,numerator,denominator,value,status,followup_known,followup_eligible FROM degree_kpi_snapshots WHERE simulation_run_id=${first.runId} ORDER BY id`, originalValues);
    assert.equal(Number((await tx`SELECT value FROM degree_kpi_snapshots WHERE id=${officialId}`)[0].value), 80);
    assert.equal((await tx`SELECT count(*)::integer AS n FROM degree_kpi_snapshots WHERE simulation_run_id=${first.runId}`)[0].n, before.n); checks++;
    await publishRun(wrapped, second.runId);
    assert.equal((await tx`SELECT simulation_run_id FROM degree_kpi_publications`)[0].simulation_run_id, second.runId);
    assert.equal((await tx`SELECT count(*)::integer AS n FROM synthetic_students WHERE id=${legacy}`)[0].n, 1); checks++;
    await assert.rejects(tx.savepoint(async (savepoint) => {
      await savepoint`UPDATE student_enrollments SET credits_passed=credits_enrolled+1`;
    }), /check constraint/); checks++;
    await assert.rejects(tx.savepoint(async (savepoint) => {
      await savepoint`UPDATE synthetic_students SET academic_status=NULL WHERE cohort_id IS NOT NULL`;
    }), /check constraint/); checks++;
    await assert.rejects(tx.savepoint(async (savepoint) => {
      await savepoint`UPDATE synthetic_students SET last_enrolled_year=entry_year-1 WHERE cohort_id IS NOT NULL`;
      await savepoint`SET CONSTRAINTS ALL IMMEDIATE`;
    }), /Inconsistent academic trajectory/); checks++;
    await assert.rejects(tx.savepoint(async (savepoint) => {
      await savepoint`UPDATE degree_kpi_snapshots SET denominator=NULL WHERE id=${officialId}`;
    }), /check constraint/); checks++;
    await assert.rejects(tx.savepoint(async (savepoint) => {
      await savepoint`UPDATE degree_kpi_snapshots SET value='NaN'::numeric WHERE id=${officialId}`;
    }), /check constraint/); checks++;
    await assert.rejects(tx.savepoint(async (savepoint) => {
      await savepoint`UPDATE degree_kpi_snapshots SET followup_known=5,followup_eligible=NULL WHERE id=${officialId}`;
    }), /check constraint/); checks++;
    const preview = await generateCatalog(wrapped,{annualEcts:60,cohortSize:40,dryRun:true});
    assert.equal(preview.studentsToGenerate,120); assert.equal(preview.eligibleOfferings,1); checks++;
    const bulk = await generateCatalog(wrapped,{annualEcts:60,cohortSize:40,publish:true,tag:"integration-catalog"});
    assert.equal(bulk.failedBatches.length,0); assert.equal(bulk.cohortsWithMissingKpis.length,0);
    assert.equal(bulk.generatedOrReusedRuns[0].publishedOfferings,1);
    assert.equal(Number((await tx`SELECT value FROM degree_kpi_snapshots WHERE id=${officialId}`)[0].value),80); checks++;
    const favorable = await generateCatalog(wrapped,{annualEcts:60,cohortSize:40,scenario:"encouraging",publish:true,tag:"integration-favorable"});
    assert.equal(favorable.failedBatches.length,0);
    assert.equal(favorable.cohortsWithMissingKpis.length,0);
    assert.ok(favorable.cohortsAwaitingFollowup.length>0);
    assert.equal(favorable.cohortCount,7);
    const favorableId=favorable.generatedOrReusedRuns[0].runId;
    assert.equal((await tx`SELECT generator_version FROM simulation_runs WHERE id=${favorableId}`)[0].generator_version,"academic-encouraging-v1");
    await recalculateRun(wrapped,favorableId); checks++;
    const oldConfig=prepareCatalogSimulation([{offering_id:offering,study_plan_id:plan,total_ects:240}],{annualEcts:60}).batches[0];
    const oldRun=await runSimulation(wrapped,oldConfig,{tag:"catalog-v1"});
    const oldFavorableConfig=prepareCatalogSimulation([{offering_id:offering,study_plan_id:plan,total_ects:240}],
      {annualEcts:60,scenario:"encouraging",fromYear:2016,toYear:2026}).batches[0];
    const oldFavorable=await runSimulation(wrapped,oldFavorableConfig,{tag:"catalog-encouraging-2016-2026-v1"});
    await tx`SET CONSTRAINTS ALL IMMEDIATE`; await tx`SET CONSTRAINTS ALL DEFERRED`;
    const manifest=await previewPreviousCatalogDeletion(wrapped);
    assert.deepEqual([...manifest.runIds].sort(),[oldRun.runId,oldFavorable.runId].sort()); assert.equal(manifest.counts.students,1400);
    await assert.rejects(deletePreviousCatalog(wrapped,{...manifest,runIds:[favorableId]}),/ajena/);
    await assert.rejects(deletePreviousCatalog(wrapped,{...manifest,counts:{...manifest.counts,students:0}}),/recuentos/);
    const deleted=await deletePreviousCatalog(wrapped,manifest);
    assert.equal(deleted.deleted,true);
    assert.equal((await tx`SELECT id FROM simulation_runs WHERE id=${oldRun.runId}`).length,0);
    assert.equal((await tx`SELECT id FROM simulation_runs WHERE id=${oldFavorable.runId}`).length,0);
    assert.equal((await tx`SELECT id FROM simulation_runs WHERE id=${favorableId}`).length,1);
    assert.equal((await tx`SELECT offering_id FROM degree_kpi_publications WHERE simulation_run_id=${favorableId}`).length,1);
    assert.equal((await tx`SELECT id FROM synthetic_academic_results WHERE student_id=${legacy}`).length,1);
    assert.equal(Number((await tx`SELECT value FROM degree_kpi_snapshots WHERE id=${officialId}`)[0].value),80); checks++;
    // Mixed execution: remove its 2016 cohort while retaining 2024 and its publication.
    await publishRun(wrapped,first.runId);
    const keptCohorts=await tx`SELECT id FROM synthetic_cohorts WHERE entry_year>=2020 ORDER BY id`;
    const keptSnapshots=await tx`SELECT s.id,s.value,s.kpi_code,s.reference_year FROM degree_kpi_snapshots s
      JOIN synthetic_cohorts c ON c.id=s.cohort_id WHERE c.entry_year>=2020 ORDER BY s.id`;
    const yearManifest=await previewBefore2020Deletion(wrapped);
    assert.ok(yearManifest.cohorts.length>0); assert.ok(yearManifest.cohortYears.every((year)=>year<2020));
    const changed=structuredClone(yearManifest); changed.cohorts[0].entryYear=2020;
    await assert.rejects(deleteBefore2020(wrapped,changed),/no válido/);
    const linkedId=deterministicId("linked-retention-protection");
    const [linkedStudent]=await tx`SELECT id FROM synthetic_students WHERE cohort_id=${yearManifest.cohorts[0].id} LIMIT 1`;
    await tx`INSERT INTO synthetic_academic_results VALUES (${linkedId},${linkedStudent.id})`;
    await assert.rejects(deleteBefore2020(wrapped,yearManifest),/resultados por asignatura/);
    await tx`DELETE FROM synthetic_academic_results WHERE id=${linkedId}`;
    const [settingsBefore]=await tx`SELECT current_setting('enable_nestloop') AS nested,current_setting('enable_mergejoin') AS merge,current_setting('work_mem') AS memory`;
    const progress=[];
    const byYear=await deleteBefore2020(wrapped,yearManifest,(event)=>progress.push(event));
    const [settingsAfter]=await tx`SELECT current_setting('enable_nestloop') AS nested,current_setting('enable_mergejoin') AS merge,current_setting('work_mem') AS memory`;
    assert.deepEqual(settingsAfter,settingsBefore);
    assert.ok(progress.some((event)=>event.stage==="Protegiendo resultados por asignatura de otros módulos" && event.status==="finished"));
    assert.equal(progress.at(-1).stage,"Transacción confirmada");
    assert.equal(byYear.deleted,true);
    assert.equal((await tx`SELECT id FROM synthetic_cohorts WHERE entry_year<2020`).length,0);
    assert.deepEqual(await tx`SELECT id FROM synthetic_cohorts WHERE entry_year>=2020 ORDER BY id`,keptCohorts);
    assert.deepEqual(await tx`SELECT s.id,s.value,s.kpi_code,s.reference_year FROM degree_kpi_snapshots s
      JOIN synthetic_cohorts c ON c.id=s.cohort_id WHERE c.entry_year>=2020 ORDER BY s.id`,keptSnapshots);
    assert.equal((await tx`SELECT offering_id FROM degree_kpi_publications WHERE simulation_run_id=${first.runId}`).length,1);
    assert.equal((await tx`SELECT id FROM synthetic_academic_results WHERE student_id=${legacy}`).length,1);
    assert.equal(Number((await tx`SELECT value FROM degree_kpi_snapshots WHERE id=${officialId}`)[0].value),80);
    await assert.rejects(runSimulation(wrapped,config),/eliminadas por año/);
    await recalculateRun(wrapped,first.runId); checks++;
    await tx`SET CONSTRAINTS ALL IMMEDIATE`;
    throw rolledBack;
  });
} catch (error) {
  if (error !== rolledBack) throw error;
} finally {
  await db.end();
}
console.log(JSON.stringify({ passed: checks, isolatedSchemaRolledBack: true, cases: "migration, reproducibility, publication, recalculation, H: official preservation, legacy compatibility, SQL integrity" }));
