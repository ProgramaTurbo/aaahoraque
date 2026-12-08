import { deterministicId, stableJson } from "../../apps/web/src/lib/degrees/kpi-admin.mjs";
import { prepareCatalogSimulation } from "./degree-kpi-catalog.mjs";

const previousPresets = [
  { version:"academic-trajectories-v1.1",tag:"catalog-v1",options:{annualEcts:60} },
  { version:"academic-encouraging-v1",tag:"catalog-encouraging-2016-2026-v1",options:{annualEcts:60,scenario:"encouraging",fromYear:2016,toYear:2026} },
];
/** Exact former presets + deterministic run identities; the 2020–2026 preset is protected. */
export function isPreviousCatalogRun(run) {
  if (run.data_source !== "synthetic") return false;
  const preset=previousPresets.find((item)=>item.version===run.generator_version);
  if (!preset) return false;
  try {
    const { report: _report, ...config } = run.config_json;
    const rows = config.offerings.map((offer) => ({ offering_id:offer.offeringId,study_plan_id:offer.studyPlanId,total_ects:offer.totalEcts }));
    const { batches } = prepareCatalogSimulation(rows,preset.options);
    if (batches.length !== 1 || stableJson(config) !== stableJson(batches[0])) return false;
    return run.id === deterministicId(preset.version + ":" + stableJson(config) + ":" + preset.tag);
  } catch { return false; }
}
async function countRows(tx, ids) {
  if (!ids.length) return { runs:0,cohorts:0,students:0,enrollments:0,employment:0,snapshots:0,publications:0 };
  const [counts] = await tx`SELECT
    (SELECT count(*) FROM simulation_runs WHERE id IN ${tx(ids)})::integer AS runs,
    (SELECT count(*) FROM synthetic_cohorts WHERE simulation_run_id IN ${tx(ids)})::integer AS cohorts,
    (SELECT count(*) FROM synthetic_students s JOIN synthetic_cohorts c ON c.id=s.cohort_id WHERE c.simulation_run_id IN ${tx(ids)})::integer AS students,
    (SELECT count(*) FROM student_enrollments e JOIN synthetic_students s ON s.id=e.student_id JOIN synthetic_cohorts c ON c.id=s.cohort_id WHERE c.simulation_run_id IN ${tx(ids)})::integer AS enrollments,
    (SELECT count(*) FROM student_employment e JOIN synthetic_students s ON s.id=e.student_id JOIN synthetic_cohorts c ON c.id=s.cohort_id WHERE c.simulation_run_id IN ${tx(ids)})::integer AS employment,
    (SELECT count(*) FROM degree_kpi_snapshots WHERE source_type='synthetic' AND simulation_run_id IN ${tx(ids)})::integer AS snapshots,
    (SELECT count(*) FROM degree_kpi_publications WHERE source_type='synthetic' AND simulation_run_id IN ${tx(ids)})::integer AS publications`;
  return { ...counts };
}
export async function previewPreviousCatalogDeletion(db) {
  return db.begin("isolation level repeatable read read only",async (tx) => {
    const versions=previousPresets.map((preset)=>preset.version);
    const candidates = await tx`SELECT id,generator_version,data_source,config_json FROM simulation_runs WHERE generator_version IN ${tx(versions)} AND data_source='synthetic' ORDER BY id`;
    const ids = candidates.filter(isPreviousCatalogRun).map((run)=>run.id);
    return { kind:"previous-catalog-deletion-v1", createdAt:new Date().toISOString(),
      selectedPresets:previousPresets.map(({version,tag})=>({version,tag})),
      protectedPreset:"catalog-encouraging-2020-2026-v1", runIds:ids, counts:await countRows(tx,ids) };
  });
}
export async function deletePreviousCatalog(db, manifest) {
  if (manifest?.kind !== "previous-catalog-deletion-v1" || !Array.isArray(manifest.runIds)
    || manifest.runIds.some((id)=>typeof id!=="string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
    || new Set(manifest.runIds).size!==manifest.runIds.length || manifest.runIds.length>10000) throw new Error("Manifiesto de borrado no válido");
  const ids = manifest.runIds;
  if (!ids.length) return { deleted:false,message:"No hay ejecuciones anteriores seleccionadas" };
  return db.begin(async (tx) => {
    // An active generator holds this lock: NOWAIT prevents deleting a run still in progress.
    const runs = await tx`SELECT id,generator_version,data_source,config_json FROM simulation_runs WHERE id IN ${tx(ids)} ORDER BY id FOR UPDATE NOWAIT`;
    if (runs.length!==ids.length || !runs.every(isPreviousCatalogRun)) throw new Error("El manifiesto incluye una ejecución ausente o ajena a la carga anterior. Repite la previsualización.");
    const counts = await countRows(tx,ids);
    if (stableJson(counts)!==stableJson(manifest.counts)) throw new Error("Los recuentos han cambiado desde la previsualización. Repite la previsualización antes de borrar.");
    const [linked] = await tx`SELECT EXISTS(SELECT 1 FROM synthetic_academic_results r JOIN synthetic_students s ON s.id=r.student_id
      JOIN synthetic_cohorts c ON c.id=s.cohort_id WHERE c.simulation_run_id IN ${tx(ids)}) AS present`;
    if (linked.present) throw new Error("Hay resultados por asignatura vinculados a estos alumnos. Se cancela para proteger ese historial.");
    await tx`DELETE FROM degree_kpi_publications WHERE source_type='synthetic' AND simulation_run_id IN ${tx(ids)}`;
    await tx`DELETE FROM degree_kpi_snapshots WHERE source_type='synthetic' AND simulation_run_id IN ${tx(ids)}`;
    await tx`DELETE FROM student_employment WHERE student_id IN (SELECT s.id FROM synthetic_students s JOIN synthetic_cohorts c ON c.id=s.cohort_id WHERE c.simulation_run_id IN ${tx(ids)})`;
    await tx`DELETE FROM student_enrollments WHERE student_id IN (SELECT s.id FROM synthetic_students s JOIN synthetic_cohorts c ON c.id=s.cohort_id WHERE c.simulation_run_id IN ${tx(ids)})`;
    await tx`DELETE FROM synthetic_students WHERE cohort_id IN (SELECT id FROM synthetic_cohorts WHERE simulation_run_id IN ${tx(ids)})`;
    await tx`DELETE FROM synthetic_cohorts WHERE simulation_run_id IN ${tx(ids)}`;
    await tx`DELETE FROM simulation_runs WHERE id IN ${tx(ids)}`;
    return { deleted:true,counts };
  });
}
