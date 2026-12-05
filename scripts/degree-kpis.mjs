#!/usr/bin/env node
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { runSimulation, publishRun, recalculateRun } from "../apps/web/src/lib/degrees/kpi-admin.mjs";
import { generateCatalog } from "./lib/degree-kpi-catalog.mjs";
import { previewPreviousCatalogDeletion, deletePreviousCatalog } from "./lib/degree-kpi-cleanup.mjs";
import { previewBefore2020Deletion,deleteBefore2020 } from "./lib/degree-kpi-retention.mjs";
const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
const postgres = require("postgres");
require("dotenv").config({ path: process.env.DEGREE_KPI_ENV_FILE ?? fileURLToPath(new URL("../apps/web/.env.local", import.meta.url)), quiet: true });
const [command, ...args] = process.argv.slice(2);
const option = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; };
if (!process.env.DATABASE_URL) throw new Error("Configura DATABASE_URL o DEGREE_KPI_ENV_FILE");
const db = postgres(process.env.DATABASE_URL, { connect_timeout: 5, max: 1 });
try {
  let result;
  if (command === "delete-before-2020") {
    if(args.includes("--confirm-delete") && args.includes("--dry-run")) throw new Error("No combines --dry-run con --confirm-delete");
    const file=option("--manifest");
    if(!file) throw new Error("Indica --manifest limpieza-antes-2020.json");
    if(args.includes("--confirm-delete")) result=await deleteBefore2020(db,JSON.parse(await readFile(file,"utf8")),
      (event)=>console.error(JSON.stringify({cleanup:event.stage,status:event.status,elapsedSeconds:event.elapsedSeconds,
        batch:event.batch,totalBatches:event.totalBatches,committedCohorts:event.committedCohorts,skippedCohorts:event.skippedCohorts})),
      {batchSize:Number(option("--batch-size") ?? 10)});
    else {
      result=await previewBefore2020Deletion(db);
      await writeFile(file,JSON.stringify(result,null,2)+"\n",{flag:"wx"});
      console.error("Solo previsualización por año: no se han borrado datos. Se conservan todas las cohortes desde 2020.");
    }
  } else if (command === "delete-previous-catalog") {
    if (args.includes("--confirm-delete") && args.includes("--dry-run")) throw new Error("No combines --dry-run con --confirm-delete");
    const file = option("--manifest");
    if (!file) throw new Error("Indica --manifest cleanup-old-kpis.json. Sin --confirm-delete solo se previsualiza.");
    if (args.includes("--confirm-delete")) {
      result = await deletePreviousCatalog(db,JSON.parse(await readFile(file,"utf8")));
    } else {
      result = await previewPreviousCatalogDeletion(db);
      await writeFile(file,JSON.stringify(result,null,2)+"\n",{flag:"wx"});
      console.error("Solo previsualización: no se han borrado datos. Revisa el manifiesto antes de usar --confirm-delete.");
    }
  } else if (command === "generate-catalog") {
    const scenario = option("--scenario") ?? "baseline";
    result = await generateCatalog(db, {
      scenario, fromYear: option("--from-year") === undefined ? undefined : Number(option("--from-year")),
      toYear: option("--to-year") === undefined ? undefined : Number(option("--to-year")),
      annualEcts: Number(option("--assume-annual-ects")), cohortSize: Number(option("--cohort-size") ?? 100),
      observationEndYear: Number(option("--observation-year") ?? (scenario === "encouraging" ? 2026 : 2025)),
      tag: option("--tag") ?? (scenario === "encouraging" ? "catalog-encouraging-2020-2026-v1" : "catalog-v1"),
      publish: args.includes("--publish"), dryRun: args.includes("--dry-run"),
    }, (event) => console.error(JSON.stringify(event)));
    if (result.failedBatches?.length || result.skipped?.length || result.cohortsWithMissingKpis?.length) process.exitCode = 1;
  } else if (command === "generate") {
    const configFile = option("--config");
    if (!configFile) throw new Error("Uso: node scripts/degree-kpis.mjs generate --config ruta.json [--tag etiqueta] [--publish]");
    const config = JSON.parse(await readFile(configFile, "utf8"));
    result = await runSimulation(db, config, { tag: option("--tag") ?? "", publish: args.includes("--publish") });
  } else if (command === "publish") result = await publishRun(db, args[0]);
  else if (command === "recalculate") result = await recalculateRun(db, args[0]);
  else if (command === "runs") {
    result = await db`SELECT r.id,r.seed,r.generator_version,r.status,r.created_at,r.completed_at,
      count(DISTINCT p.offering_id)::integer AS published_offerings
      FROM simulation_runs r LEFT JOIN degree_kpi_publications p ON p.simulation_run_id=r.id
      GROUP BY r.id ORDER BY r.created_at DESC LIMIT 30`;
  } else if (command === "catalog") {
    const degree = option("--degree");
    if (degree && !/^[0-9a-f-]{36}$/i.test(degree)) throw new Error("UUID no válido");
    result = await db`SELECT o.id AS offering_id,d.id AS degree_id,d.name,u.official_name AS university,c.official_name AS center,
      p.id AS study_plan_id,p.total_ects,p.status FROM degree_offerings o JOIN degrees d ON d.id=o.degree_id
      JOIN universities u ON u.id=o.university_id LEFT JOIN academic_centers c ON c.id=o.academic_center_id
      JOIN study_plans p ON p.degree_offering_id=o.id WHERE ${degree ? db`d.id=${degree}` : db`true`}
      ORDER BY d.name,u.official_name,p.status LIMIT 100`;
  } else throw new Error("Comandos: catalog, runs, generate, generate-catalog, delete-previous-catalog, delete-before-2020, publish, recalculate");
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally { await db.end(); }
