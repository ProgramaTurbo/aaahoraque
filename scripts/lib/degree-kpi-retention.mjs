import { stableJson } from "../../apps/web/src/lib/degrees/kpi-admin.mjs";

const versions = ["academic-trajectories-v1", "academic-trajectories-v1.1", "academic-encouraging-v1"];
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function isCohortBefore2020(row) {
  return row.data_source === "synthetic" && versions.includes(row.generator_version)
    && Number.isInteger(row.entry_year) && row.entry_year < 2020;
}
const identity = (row) => ({ id:row.id,runId:row.simulation_run_id,offeringId:row.offering_id,entryYear:row.entry_year });
const array = (tx,ids) => tx.array(ids,2950); // PostgreSQL UUID OID; one parameter instead of thousands.
async function countsFor(tx,ids,runIds) {
  if (!ids.length) return { cohorts:0,students:0,enrollments:0,employment:0,snapshots:0,publicationsToRemove:0 };
  const [counts] = await tx`SELECT
    (SELECT count(*) FROM synthetic_cohorts WHERE id=ANY(${array(tx,ids)}::uuid[]))::integer AS cohorts,
    (SELECT count(*) FROM synthetic_students WHERE cohort_id=ANY(${array(tx,ids)}::uuid[]))::integer AS students,
    (SELECT count(*) FROM student_enrollments e JOIN synthetic_students s ON s.id=e.student_id WHERE s.cohort_id=ANY(${array(tx,ids)}::uuid[]))::integer AS enrollments,
    (SELECT count(*) FROM student_employment e JOIN synthetic_students s ON s.id=e.student_id WHERE s.cohort_id=ANY(${array(tx,ids)}::uuid[]))::integer AS employment,
    (SELECT count(*) FROM degree_kpi_snapshots WHERE source_type='synthetic' AND cohort_id=ANY(${array(tx,ids)}::uuid[]))::integer AS snapshots,
    (SELECT count(*) FROM degree_kpi_publications p WHERE p.source_type='synthetic' AND p.simulation_run_id=ANY(${array(tx,runIds)}::uuid[])
      AND NOT EXISTS(SELECT 1 FROM synthetic_cohorts c WHERE c.simulation_run_id=p.simulation_run_id AND c.offering_id=p.offering_id
        AND NOT(c.id=ANY(${array(tx,ids)}::uuid[]))))::integer AS "publicationsToRemove"`;
  return {...counts};
}
export async function previewBefore2020Deletion(db) {
  return db.begin("isolation level repeatable read read only",async(tx)=>{
    const rows = await tx`SELECT c.id,c.simulation_run_id,c.offering_id,c.entry_year,r.generator_version,r.data_source
      FROM synthetic_cohorts c JOIN simulation_runs r ON r.id=c.simulation_run_id
      WHERE c.entry_year<2020 AND r.data_source='synthetic' AND r.generator_version=ANY(${tx.array(versions)}::text[])
      ORDER BY c.id`;
    const cohorts=rows.filter(isCohortBefore2020).map(identity);
    const ids=cohorts.map((c)=>c.id), runIds=[...new Set(cohorts.map((c)=>c.runId))];
    return {kind:"degree-kpi-before-2020-v1",createdAt:new Date().toISOString(),beforeYear:2020,
      cohortYears:[...new Set(cohorts.map((c)=>c.entryYear))].sort((a,b)=>a-b),
      cohorts,counts:await countsFor(tx,ids,runIds)};
  });
}
export async function deleteBefore2020(db,manifest,progress=()=>{},options={}) {
  if(manifest?.kind!=="degree-kpi-before-2020-v1" || manifest.beforeYear!==2020 || !Array.isArray(manifest.cohorts)
    || manifest.cohorts.length>100000 || manifest.cohorts.some((c)=>!c || !uuid.test(c.id) || !uuid.test(c.runId)
      || !uuid.test(c.offeringId) || !Number.isInteger(c.entryYear) || c.entryYear>=2020)
    || new Set(manifest.cohorts.map((c)=>c.id)).size!==manifest.cohorts.length) throw new Error("Manifiesto de cohortes anteriores a 2020 no válido");
  if(!manifest.cohorts.length) return {deleted:false,message:"No hay cohortes anteriores a 2020 seleccionadas"};
  const batchSize=options.batchSize ?? 10;
  if(!Number.isInteger(batchSize) || batchSize<1 || batchSize>100) throw new Error("--batch-size debe ser un entero entre 1 y 100 cohortes");
  let committed=0,skipped=0;
  const totalBatches=Math.ceil(manifest.cohorts.length/batchSize);
  const counts={cohorts:0,students:0,enrollments:0,employment:0,snapshots:0,publicationsToRemove:0};
  for(let offset=0;offset<manifest.cohorts.length;offset+=batchSize) {
    const batch=Math.floor(offset/batchSize)+1;
    const report=(event)=>progress({...event,batch,totalBatches,committedCohorts:committed,skippedCohorts:skipped});
    const result=await deleteBatch(db,{...manifest,cohorts:manifest.cohorts.slice(offset,offset+batchSize)},report);
    committed+=result.counts.cohorts;
    skipped+=result.skipped;
    for(const key of Object.keys(counts)) counts[key]+=result.counts[key];
    // Emitted only AFTER postgres.js has successfully committed this batch.
    report({stage:"Lote confirmado",status:"committed",elapsedSeconds:0});
  }
  return {deleted:committed>0,beforeYear:2020,counts,skippedCohorts:skipped,totalBatches,retainedYears:"2020 y posteriores"};
}
async function deleteBatch(db,manifest,progress) {
  const ids=manifest.cohorts.map((c)=>c.id), runIds=[...new Set(manifest.cohorts.map((c)=>c.runId))];
  const step=async(stage,operation)=>{
    const started=Date.now();
    progress({stage,status:"started",elapsedSeconds:0});
    const timer=setInterval(()=>progress({stage,status:"running",elapsedSeconds:Math.floor((Date.now()-started)/1000)}),20000);
    try { const value=await operation(); progress({stage,status:"finished",elapsedSeconds:Math.floor((Date.now()-started)/1000)}); return value; }
    finally { clearInterval(timer); }
  };
  const result=await db.begin(async(tx)=>{
    progress({stage:"Bloqueando y validando las cohortes seleccionadas",status:"started",elapsedSeconds:0});
    const runs=await tx`SELECT id,config_json FROM simulation_runs WHERE id=ANY(${array(tx,runIds)}::uuid[]) ORDER BY id FOR UPDATE NOWAIT`;
    const rows=await tx`SELECT c.id,c.simulation_run_id,c.offering_id,c.entry_year,r.generator_version,r.data_source
      FROM synthetic_cohorts c JOIN simulation_runs r ON r.id=c.simulation_run_id
      WHERE c.id=ANY(${array(tx,ids)}::uuid[]) ORDER BY c.id FOR UPDATE OF c NOWAIT`;
    const sorted=(list)=>[...list].sort((a,b)=>a.id.localeCompare(b.id));
    const present=new Set(rows.map((c)=>c.id));
    const missing=manifest.cohorts.filter((c)=>!present.has(c.id));
    // The audit is committed atomically with deletion: absence alone never authorizes a skip.
    for(const cohort of missing) {
      const audit=runs.find((r)=>r.id===cohort.runId)?.config_json?.retention?.deletedCohorts;
      if(!Array.isArray(audit) || !audit.some((c)=>stableJson(c)===stableJson(cohort)))
        throw new Error("Falta una cohorte sin registro de borrado confirmado. Revisa el manifiesto.");
    }
    if(!rows.every(isCohortBefore2020)
      || stableJson(sorted(rows.map(identity)))!==stableJson(sorted(manifest.cohorts.filter((c)=>present.has(c.id))))) throw new Error("Las cohortes han cambiado o el manifiesto incluye años protegidos. Repite la previsualización.");
    if(!rows.length) return {counts:{cohorts:0,students:0,enrollments:0,employment:0,snapshots:0,publicationsToRemove:0},skipped:missing.length};
    const counts=await step("Comprobando los recuentos del manifiesto",()=>countsFor(tx,ids,runIds));
    // Global preview counts cannot be compared to an individual/resumed batch.
    if(!manifest.counts || Object.entries(counts).some(([key,value])=>!Number.isInteger(manifest.counts[key]) || manifest.counts[key]<0 || value>manifest.counts[key]))
      throw new Error("Los recuentos del lote exceden el manifiesto. Repite la previsualización.");
    const linked=await step("Protegiendo resultados por asignatura de otros módulos",async()=>{
      // EXISTS favors a low-startup nested loop, but almost all target students have no results.
      // At this volume that causes millions of random index reads. Use a bounded-memory hash
      // join for this one safety check; preserve and restore the caller's transaction settings.
      const [settings]=await tx`SELECT current_setting('enable_nestloop') AS nested,current_setting('enable_mergejoin') AS merge,
        current_setting('work_mem') AS memory`;
      await tx`SELECT set_config('enable_nestloop','off',true),set_config('enable_mergejoin','off',true),set_config('work_mem','32MB',true)`;
      const [found]=await tx`SELECT EXISTS(SELECT 1 FROM synthetic_academic_results r JOIN synthetic_students s ON s.id=r.student_id
        WHERE s.cohort_id=ANY(${array(tx,ids)}::uuid[])) AS present`;
      await tx`SELECT set_config('enable_nestloop',${settings.nested},true),set_config('enable_mergejoin',${settings.merge},true),set_config('work_mem',${settings.memory},true)`;
      return found.present;
    });
    if(linked) throw new Error("Se cancela: estos alumnos tienen resultados por asignatura que deben protegerse.");
    // Drop a publication only if its offer/run will have no retained cohort at all.
    await step("Retirando publicaciones sin cohortes conservadas",()=>tx`DELETE FROM degree_kpi_publications p WHERE p.source_type='synthetic' AND p.simulation_run_id=ANY(${array(tx,runIds)}::uuid[])
      AND NOT EXISTS(SELECT 1 FROM synthetic_cohorts c WHERE c.simulation_run_id=p.simulation_run_id AND c.offering_id=p.offering_id
        AND NOT(c.id=ANY(${array(tx,ids)}::uuid[])))`);
    await step("Eliminando KPI de las cohortes antiguas",()=>tx`DELETE FROM degree_kpi_snapshots WHERE source_type='synthetic' AND cohort_id=ANY(${array(tx,ids)}::uuid[])`);
    await step("Eliminando seguimientos laborales antiguos",()=>tx`DELETE FROM student_employment WHERE student_id IN (SELECT id FROM synthetic_students WHERE cohort_id=ANY(${array(tx,ids)}::uuid[]))`);
    await step("Eliminando matrículas antiguas",()=>tx`DELETE FROM student_enrollments WHERE student_id IN (SELECT id FROM synthetic_students WHERE cohort_id=ANY(${array(tx,ids)}::uuid[]))`);
    await step("Eliminando alumnos de las cohortes antiguas",()=>tx`DELETE FROM synthetic_students WHERE cohort_id=ANY(${array(tx,ids)}::uuid[])`);
    await step("Eliminando cohortes anteriores a 2020",()=>tx`DELETE FROM synthetic_cohorts WHERE id=ANY(${array(tx,ids)}::uuid[])`);
    // Keep the original run/configuration for audit, with explicit records of removed cohorts.
    await step("Actualizando el registro de auditoría",async()=>{ for(const run of runs) {
      const removed=rows.filter((c)=>c.simulation_run_id===run.id).map(identity);
      const keys=new Set(removed.map((c)=>c.offeringId+":"+c.entryYear));
      const config={...run.config_json,retention:{...run.config_json.retention,
        deletedCohorts:[...(run.config_json.retention?.deletedCohorts??[]),...removed],lastDeletedAt:new Date().toISOString()}};
      if(Array.isArray(config.report)) config.report=config.report.filter((r)=>!keys.has(r.offeringId+":"+r.entryYear));
      await tx`UPDATE simulation_runs SET config_json=${tx.json(config)} WHERE id=${run.id}`;
    }});
    progress({stage:"Confirmando la transacción",status:"started",elapsedSeconds:0});
    return {counts,skipped:missing.length};
  });
  progress({stage:"Transacción confirmada",status:"finished",elapsedSeconds:0});
  return result;
}
