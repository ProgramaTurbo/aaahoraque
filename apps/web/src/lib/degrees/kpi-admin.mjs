import { createHash } from "node:crypto";
import {
  parseSimulationConfig, calibrateSimulation, calculateKpis, calculateHistory, validateCohort,
  formulaVersion, simulationGeneratorVersion,
} from "./kpi-model.ts";

export function stableJson(value) {
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().map((key) => JSON.stringify(key) + ":" + stableJson(value[key])).join(",") + "}";
  return JSON.stringify(value);
}
export function deterministicId(value) {
  const hex = createHash("sha256").update(value).digest("hex");
  return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-5" + hex.slice(13, 16) + "-a" + hex.slice(17, 20) + "-" + hex.slice(20, 32);
}
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function requireUuid(value) {
  if (typeof value !== "string" || !uuidPattern.test(value)) throw new Error("UUID no válido");
}
async function insertBatches(tx, table, records) {
  for (let index = 0; index < records.length; index += 250) {
    const batch = records.slice(index, index + 250);
    if (batch.length) await tx`INSERT INTO ${tx(table)} ${tx(batch)}`;
  }
}
export function snapshotRecords(data, config, runId, cohortId, offeringId, recordedGeneratorVersion = simulationGeneratorVersion(config)) {
  const metrics = [...calculateKpis(data, config.minimumSamples), ...calculateHistory(data, config.minimumSamples)];
  return metrics.map((item) => ({
    id: deterministicId(cohortId + ":" + formulaVersion + ":" + item.kpiCode + ":" + item.population + ":" + item.referenceYear),
    offering_id: offeringId, cohort_id: cohortId,
    period_start: String(item.referenceYear) + "-09-01",
    period_end: String(item.population === "entry_year" ? data.observationEndYear + 1 : item.referenceYear + 1) + "-06-30",
    kpi_code: item.kpiCode, numerator: item.numerator, denominator: item.denominator, value: item.value, unit: item.unit,
    sample_size: item.sampleSize, status: item.status, source_type: "synthetic",
    source_reference: "Simulación " + recordedGeneratorVersion + (config.calibrationReference ? " · Parámetros de calibración: " + config.calibrationReference : " · Escenario genérico sin calibración oficial por centro"),
    formula_version: formulaVersion, simulation_run_id: runId, reference_year: item.referenceYear,
    observation_end_year: item.observationEndYear, population: item.population, reason: item.reason,
    followup_known: item.followupKnown, followup_eligible: item.followupEligible, followup_coverage: item.followupCoverage,
  }));
}
async function saveCohort(tx, cohort, data, config, runId) {
  await tx`INSERT INTO synthetic_cohorts ${tx({
    id: cohort.id, offering_id: cohort.offeringId, study_plan_id: cohort.studyPlanId, simulation_run_id: runId,
    entry_year: data.entryYear, student_count: data.studentCount, observation_end_year: data.observationEndYear,
    degree_duration_years: data.degreeDurationYears, total_ects: data.totalEcts,
  })}`;
  const ids = new Map(data.students.map((student) => [student.id, deterministicId(cohort.id + ":" + student.id)]));
  await insertBatches(tx, "synthetic_students", data.students.map((student) => ({
    id: ids.get(student.id), cohort_id: cohort.id, study_plan_id: cohort.studyPlanId, synthetic_code: "KPI-" + ids.get(student.id),
    admission_year: student.entryYear, generator_version: simulationGeneratorVersion(config), entry_year: student.entryYear,
    graduation_year: student.graduationYear, academic_status: student.academicStatus, last_enrolled_year: student.lastEnrolledYear,
    exit_reason: student.exitReason, latent_preparation: student.latentPreparation, latent_persistence: student.latentPersistence,
  })));
  await insertBatches(tx, "student_enrollments", data.enrollments.map((row) => ({
    id: deterministicId(cohort.id + ":" + row.studentId + ":enrollment:" + row.academicYear), student_id: ids.get(row.studentId),
    academic_year: row.academicYear, credits_enrolled: row.creditsEnrolled, credits_passed: row.creditsPassed,
    credits_recognized: row.creditsRecognized, enrollment_status: row.enrollmentStatus,
    credit_blocks: tx.json(row.creditBlocks ?? []),
  })));
  await insertBatches(tx, "student_employment", data.employment.map((row) => ({
    id: deterministicId(cohort.id + ":" + row.studentId + ":employment:" + row.observationDate), student_id: ids.get(row.studentId),
    observation_date: row.observationDate, months_since_graduation: row.monthsSinceGraduation,
    employment_status: row.employmentStatus, job_related_to_degree: row.jobRelatedToDegree, employment_data_known: row.employmentDataKnown,
  })));
  await insertBatches(tx, "degree_kpi_snapshots", snapshotRecords(data, config, runId, cohort.id, cohort.offeringId, simulationGeneratorVersion(config)));
}
export async function publishRun(db, runId) {
  requireUuid(runId);
  return db.begin(async (tx) => {
    const [run] = await tx`SELECT id FROM simulation_runs WHERE id = ${runId} AND status = 'completed' FOR SHARE`;
    if (!run) throw new Error("La ejecución no está completada");
    const offerings = await tx`SELECT DISTINCT offering_id FROM degree_kpi_snapshots WHERE simulation_run_id = ${runId} AND source_type = 'synthetic'`;
    if (!offerings.length) throw new Error("La ejecución no tiene snapshots");
    for (const { offering_id } of offerings) {
      await tx`INSERT INTO degree_kpi_publications (offering_id,source_type,simulation_run_id)
        VALUES (${offering_id},'synthetic',${runId})
        ON CONFLICT (offering_id,source_type) DO UPDATE SET simulation_run_id = EXCLUDED.simulation_run_id, published_at = now()`;
    }
    return { runId, publishedOfferings: offerings.length };
  });
}
export async function runSimulation(db, input, { tag = "", publish = false } = {}) {
  if (!input || !Array.isArray(input.offerings) || input.offerings.length < 1 || input.offerings.length > 30) throw new Error("Indica entre una y treinta ofertas por ejecución");
  const years = input.entryYears ?? [input.entryYear ?? 2016];
  if (!Array.isArray(years) || years.length < 1 || years.length > 12 || new Set(years).size !== years.length) throw new Error("Indica hasta doce cohortes distintas");
  const offerings = input.offerings.map((offer) => {
    requireUuid(offer.offeringId); requireUuid(offer.studyPlanId);
    if (!Number.isFinite(offer.degreeDurationYears ?? input.degreeDurationYears)) throw new Error("Indica la duración teórica de cada oferta");
    return { ...offer };
  }).sort((a, b) => a.offeringId.localeCompare(b.offeringId));
  if (new Set(offerings.map((offer) => offer.offeringId)).size !== offerings.length) throw new Error("Oferta duplicada");
  for (const offer of offerings) {
    const [plan] = await db`SELECT total_ects FROM study_plans WHERE id = ${offer.studyPlanId} AND degree_offering_id = ${offer.offeringId}`;
    if (!plan) throw new Error("El plan no pertenece a la oferta");
    if (offer.totalEcts !== undefined && Number(plan.total_ects) !== offer.totalEcts) throw new Error("Los ECTS configurados no coinciden con el plan");
    offer.totalEcts = Number(plan.total_ects);
    for (const year of years) parseSimulationConfig({ ...input, ...offer, entryYear: year });
  }
  const normalized = { ...input, offerings, entryYears: [...years].sort((a, b) => a - b) };
  const version = simulationGeneratorVersion(input);
  const runId = deterministicId(version + ":" + stableJson(normalized) + ":" + tag);
  const [existing] = await db`SELECT status,config_json->'retention' AS retention FROM simulation_runs WHERE id = ${runId}`;
  if (existing) {
    if(existing.retention?.deletedCohorts?.length) throw new Error("Esta ejecución tiene cohortes eliminadas por año. Usa la configuración 2020–2026 o una etiqueta nueva; no se recrearán automáticamente.");
    if (existing.status !== "completed") throw new Error("La ejecución ya existe y no está completada. Usa otra etiqueta para un nuevo intento.");
    return { runId, reused: true, ...(publish ? await publishRun(db, runId) : {}) };
  }
  const base = parseSimulationConfig({ ...input, entryYear: years[0] });
  await db`INSERT INTO simulation_runs ${db({ id: runId, seed: base.randomSeed, generator_version: version, config_json: db.json(normalized), status: "running", data_source: "synthetic" })} ON CONFLICT DO NOTHING`;
  try {
    const report = await db.begin(async (tx) => {
      // A lock serializes retries of this exact run; new tagged runs remain independent.
      const [locked] = await tx`SELECT status FROM simulation_runs WHERE id = ${runId} FOR UPDATE`;
      if (locked.status !== "running") throw new Error("La ejecución ya ha sido procesada");
      const cohorts = [];
      for (const offer of offerings) for (const year of normalized.entryYears) {
        const seed = createHash("sha256").update(String(base.randomSeed) + ":" + offer.offeringId + ":" + year).digest().readUInt32BE(0) & 0x7fffffff;
        const config = parseSimulationConfig({ ...input, ...offer, entryYear: year, randomSeed: seed });
        const calibrated = calibrateSimulation(config);
        const cohortId = deterministicId(runId + ":" + offer.offeringId + ":" + year);
        await saveCohort(tx, { id: cohortId, ...offer }, calibrated.data, config, runId);
        cohorts.push({ offeringId: offer.offeringId, entryYear: year, converged: calibrated.converged, attempts: calibrated.attempts, effectiveConfig: calibrated.effectiveConfig });
      }
      await tx`UPDATE simulation_runs SET status='completed', completed_at=now(), config_json=${tx.json({ ...normalized, report: cohorts })} WHERE id=${runId}`;
      return cohorts;
    });
    return { runId, reused: false, cohorts: report, ...(publish ? await publishRun(db, runId) : {}) };
  } catch (error) {
    await db`UPDATE simulation_runs SET status='failed',error=${String(error.message).slice(0, 1000)} WHERE id=${runId} AND status='running'`;
    throw error;
  }
}
export async function recalculateRun(db, runId) {
  requireUuid(runId);
  return db.begin(async (tx) => {
    const [run] = await tx`SELECT config_json,status,generator_version FROM simulation_runs WHERE id=${runId} AND status='completed' FOR UPDATE`;
    if (!run) throw new Error("Ejecución completada no encontrada");
    const cohorts = await tx`SELECT * FROM synthetic_cohorts WHERE simulation_run_id=${runId} ORDER BY offering_id,entry_year`;
    let count = 0;
    for (const cohort of cohorts) {
      const students = await tx`SELECT * FROM synthetic_students WHERE cohort_id=${cohort.id} ORDER BY id`;
      const enrollments = await tx`SELECT e.* FROM student_enrollments e JOIN synthetic_students s ON s.id=e.student_id WHERE s.cohort_id=${cohort.id} ORDER BY e.student_id,e.academic_year`;
      const employment = await tx`SELECT e.* FROM student_employment e JOIN synthetic_students s ON s.id=e.student_id WHERE s.cohort_id=${cohort.id} ORDER BY e.student_id,e.observation_date`;
      const data = {
        entryYear: cohort.entry_year, observationEndYear: cohort.observation_end_year, degreeDurationYears: cohort.degree_duration_years,
        totalEcts: Number(cohort.total_ects), studentCount: cohort.student_count,
        students: students.map((s) => ({ id:s.id, entryYear:s.entry_year, graduationYear:s.graduation_year, academicStatus:s.academic_status,
          lastEnrolledYear:s.last_enrolled_year, exitReason:s.exit_reason, latentPreparation:Number(s.latent_preparation), latentPersistence:Number(s.latent_persistence) })),
        enrollments: enrollments.map((e) => ({ studentId:e.student_id, academicYear:e.academic_year, creditsEnrolled:Number(e.credits_enrolled), creditsPassed:Number(e.credits_passed),
          creditsRecognized:Number(e.credits_recognized), enrollmentStatus:e.enrollment_status, creditBlocks:e.credit_blocks })),
        employment: employment.map((e) => ({ studentId:e.student_id, observationDate:e.observation_date instanceof Date ? e.observation_date.toISOString().slice(0,10) : String(e.observation_date), monthsSinceGraduation:e.months_since_graduation,
          employmentStatus:e.employment_status, jobRelatedToDegree:e.job_related_to_degree, employmentDataKnown:e.employment_data_known })),
      };
      const errors = validateCohort(data);
      if (errors.length) throw new Error(errors.join("; "));
      const original = run.config_json.report?.find((item) => item.offeringId === cohort.offering_id && item.entryYear === cohort.entry_year)?.effectiveConfig;
      const config = parseSimulationConfig({ ...run.config_json, ...original, entryYear:cohort.entry_year, observationEndYear:cohort.observation_end_year, totalEcts:Number(cohort.total_ects),degreeDurationYears:cohort.degree_duration_years });
      const records = snapshotRecords(data, config, runId, cohort.id, cohort.offering_id, run.generator_version);
      for (const record of records) {
        await tx`INSERT INTO degree_kpi_snapshots ${tx(record)}
          ON CONFLICT (id) DO UPDATE SET numerator=EXCLUDED.numerator,denominator=EXCLUDED.denominator,value=EXCLUDED.value,
            sample_size=EXCLUDED.sample_size,status=EXCLUDED.status,reason=EXCLUDED.reason,followup_known=EXCLUDED.followup_known,
            followup_eligible=EXCLUDED.followup_eligible,followup_coverage=EXCLUDED.followup_coverage,calculated_at=now()
          WHERE degree_kpi_snapshots.source_type='synthetic' AND degree_kpi_snapshots.simulation_run_id=${runId}
            AND degree_kpi_snapshots.formula_version=${formulaVersion}`;
      }
      count += records.length;
    }
    return { runId, recalculatedSnapshots: count };
  });
}
