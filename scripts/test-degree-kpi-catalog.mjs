import test from "node:test";
import assert from "node:assert/strict";
import { prepareCatalogSimulation } from "./lib/degree-kpi-catalog.mjs";
import { parseSimulationConfig, simulateCohort, calculateKpis, calibrateSimulation, encouragingRanges, simulationGeneratorVersion } from "../apps/web/src/lib/degrees/kpi-model.ts";
import { isPreviousCatalogRun } from "./lib/degree-kpi-cleanup.mjs";
import { deterministicId,stableJson } from "../apps/web/src/lib/degrees/kpi-admin.mjs";
import { isCohortBefore2020,deleteBefore2020 } from "./lib/degree-kpi-retention.mjs";
const row = (i, ects=240) => ({ offering_id: "offer-"+String(i).padStart(4,"0"), study_plan_id: "plan-"+i, total_ects: ects, degree: "Degree" });
test("todo el catálogo se reparte sin duplicar ofertas ni exceder diez por lote", () => {
  const rows = Array.from({length: 35},(_,i) => row(i));
  const a = prepareCatalogSimulation(rows, {annualEcts:60});
  assert.equal(a.summary.eligibleOfferings,35); assert.equal(a.batches.length,4);
  assert.equal(a.summary.studentsToGenerate,10500);
  assert.deepEqual(a,prepareCatalogSimulation([...rows].reverse(),{annualEcts:60}));
  assert.equal(new Set(a.batches.flatMap((b)=>b.offerings.map((o)=>o.offeringId))).size,35);
});
test("duración simulada explícita y ventana suficiente para los cinco KPI", () => {
  const a = prepareCatalogSimulation([row(1,60),row(2,240),row(3,360),row(4,600)],{annualEcts:60});
  assert.equal(a.summary.durationIsOfficial,false);
  for (const batch of a.batches) for (const offer of batch.offerings) {
    assert.equal(offer.degreeDurationYears,Math.ceil(offer.totalEcts/60));
    for (const year of batch.entryYears) {
      const cfg = parseSimulationConfig({...batch,...offer,entryYear:year});
      const kpis = calculateKpis(simulateCohort(cfg),cfg.minimumSamples);
      assert.ok(kpis.every((k)=>k.status==="available"), JSON.stringify({year,offer,kpis}));
    }
  }
});
test("faltas de plan se informan y el supuesto debe ser explícito", () => {
  assert.throws(()=>prepareCatalogSimulation([row(1)]),/assume-annual-ects/);
  assert.throws(()=>prepareCatalogSimulation([row(1)],{annualEcts:60,cohortSize:0}));
  assert.throws(()=>prepareCatalogSimulation([row(1),row(1)],{annualEcts:60}),/duplicada/);
  const a = prepareCatalogSimulation([{...row(1),study_plan_id:null},row(2,0),row(3,1200)],{annualEcts:60});
  assert.equal(a.skipped.length,3); assert.equal(a.batches.length,0);
});

test("escenario favorable cubre siete cohortes 2020–2026 y conserva el escenario anterior", () => {
  const p = prepareCatalogSimulation([row(1)],{annualEcts:60,scenario:"encouraging"});
  assert.deepEqual(p.batches[0].entryYears,Array.from({length:7},(_,i)=>2020+i));
  assert.equal(p.summary.studentsPerOffering,700); assert.equal(p.summary.observationEndYear,2026);
  assert.equal(p.summary.studentsToGenerate,700);
  const legacy=prepareCatalogSimulation([row(1)],{annualEcts:60});
  assert.equal(Object.hasOwn(legacy.batches[0],"scenario"),false);
  assert.notEqual(simulationGeneratorVersion(p.batches[0]),simulationGeneratorVersion(legacy.batches[0]));
  assert.throws(()=>prepareCatalogSimulation([row(1)],{annualEcts:60,fromYear:2016,toYear:2026,observationEndYear:2025}),/intervalo/);
});
test("rangos favorables proceden de historiales válidos de cohortes maduras", () => {
  for (const ects of [60,240,300,360,600]) for (const seed of [42,111,9043]) {
    const {batches:[batch]}=prepareCatalogSimulation([row(1,ects)],{annualEcts:60,scenario:"encouraging"});
    const cfg=parseSimulationConfig({...batch,...batch.offerings[0],entryYear:2020,randomSeed:seed});
    const result=calibrateSimulation(cfg);
    assert.equal(result.converged,true,JSON.stringify({ects,seed,last:result.attempts.at(-1)}));
    for(const kpi of calculateKpis(result.data,10)) {
      const [min,max]=encouragingRanges[kpi.kpiCode];
      assert.ok(kpi.value>=min && kpi.value<=max,JSON.stringify(kpi));
    }
    assert.deepEqual(calibrateSimulation(cfg),result);
  }
});
test("cohorte 2026 conserva null y no repite calibración por falta de seguimiento", () => {
  const {batches:[batch]}=prepareCatalogSimulation([row(1)],{annualEcts:60,scenario:"encouraging"});
  const cfg=parseSimulationConfig({...batch,...batch.offerings[0],entryYear:2026});
  const result=calibrateSimulation(cfg), kpis=calculateKpis(result.data,10);
  assert.equal(kpis.find(k=>k.kpiCode==="on_time").status,"immature_cohort");
  assert.equal(kpis.find(k=>k.kpiCode==="employment").value,null);
  assert.equal(result.converged,false); assert.equal(result.attempts.length,1);
});

test("borrado reconoce solo el preset original y su etiqueta exacta",()=>{
  const config=prepareCatalogSimulation([row(1)],{annualEcts:60}).batches[0];
  const run={id:deterministicId("academic-trajectories-v1.1:"+stableJson(config)+":catalog-v1"),generator_version:"academic-trajectories-v1.1",data_source:"synthetic",config_json:{...config,report:[{any:"metadata"}]}};
  assert.equal(isPreviousCatalogRun(run),true);
  assert.equal(isPreviousCatalogRun({...run,id:deterministicId("academic-trajectories-v1.1:"+stableJson(config)+":other-tag")}),false);
  assert.equal(isPreviousCatalogRun({...run,generator_version:"academic-encouraging-v1"}),false);
  assert.equal(isPreviousCatalogRun({...run,data_source:"official"}),false);
  assert.equal(isPreviousCatalogRun({...run,config_json:{...config,cohortSize:200}}),false);
  assert.equal(isPreviousCatalogRun({...run,config_json:{...config,entryYears:[2016,2018,2024]}}),false);
});

test("borrado incluye favorable 2016–2026 y protege 2020–2026 aunque se altere la etiqueta",()=>{
  const old=prepareCatalogSimulation([row(1)],{annualEcts:60,scenario:"encouraging",fromYear:2016,toYear:2026}).batches[0];
  const current=prepareCatalogSimulation([row(1)],{annualEcts:60,scenario:"encouraging"}).batches[0];
  const make=(config,tag)=>({generator_version:"academic-encouraging-v1",data_source:"synthetic",config_json:config,
    id:deterministicId("academic-encouraging-v1:"+stableJson(config)+":"+tag)});
  assert.equal(isPreviousCatalogRun(make(old,"catalog-encouraging-2016-2026-v1")),true);
  assert.equal(isPreviousCatalogRun(make(old,"other-tag")),false);
  assert.equal(isPreviousCatalogRun(make(current,"catalog-encouraging-2020-2026-v1")),false);
  assert.equal(isPreviousCatalogRun(make(current,"catalog-encouraging-2016-2026-v1")),false);
});

test("selección por cohorte elimina solo años anteriores a 2020 del simulador de Carreras",()=>{
  for(const generator_version of ["academic-trajectories-v1","academic-trajectories-v1.1","academic-encouraging-v1"]){
    for(let year=2010;year<=2026;year++) assert.equal(isCohortBefore2020({entry_year:year,generator_version,data_source:"synthetic"}),year<2020);
  }
  assert.equal(isCohortBefore2020({entry_year:2016,generator_version:"synthetic_results_v4",data_source:"synthetic"}),false);
  assert.equal(isCohortBefore2020({entry_year:2016,generator_version:"academic-encouraging-v1",data_source:"official"}),false);
  assert.equal(isCohortBefore2020({entry_year:null,generator_version:"academic-encouraging-v1",data_source:"synthetic"}),false);
});
test("manifiestos de años protegidos se rechazan antes de acceder a la BBDD",async()=>{
  const id=deterministicId("retention-test");
  const manifest={kind:"degree-kpi-before-2020-v1",beforeYear:2020,cohorts:[{id,runId:id,offeringId:id,entryYear:2020}]};
  await assert.rejects(deleteBefore2020(null,manifest),/no válido/);
  await assert.rejects(deleteBefore2020(null,{...manifest,beforeYear:2027}),/no válido/);
  assert.equal((await deleteBefore2020(null,{...manifest,cohorts:[]})).deleted,false);
});
