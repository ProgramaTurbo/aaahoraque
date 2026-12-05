import { runSimulation } from "../../apps/web/src/lib/degrees/kpi-admin.mjs";

/** This duration is an explicit simulation assumption, never an official catalog field. */
export function prepareCatalogSimulation(rows, { annualEcts, cohortSize = 100, observationEndYear, scenario = "baseline", fromYear, toYear } = {}) {
  if (!["baseline", "encouraging"].includes(scenario)) throw new Error("Escenario no válido");
  observationEndYear ??= scenario === "encouraging" ? 2026 : 2025;
  if (scenario === "encouraging") { fromYear ??= 2020; toYear ??= 2026; }
  const hasRange = fromYear !== undefined || toYear !== undefined;
  if (hasRange && (!Number.isInteger(fromYear) || !Number.isInteger(toYear) || fromYear < 1950 || toYear < fromYear || toYear > observationEndYear || toYear-fromYear >= 12 || observationEndYear-fromYear > 30)) throw new Error("Indica un intervalo de hasta doce cohortes, dentro de la ventana de observación");
  if (!Number.isFinite(annualEcts) || annualEcts <= 0 || annualEcts > 100) throw new Error("Indica --assume-annual-ects 60 para adoptar explícitamente una duración simulada, no oficial");
  if (!Number.isInteger(cohortSize) || cohortSize < 10 || cohortSize > 10000) throw new Error("El tamaño por cohorte debe ser un entero entre 10 y 10000");
  if (!Number.isInteger(observationEndYear) || observationEndYear < 1980 || observationEndYear > 2100) throw new Error("Año de observación no válido");
  const groups = new Map(), skipped = [], seen = new Set();
  for (const row of [...rows].sort((a,b) => a.offering_id.localeCompare(b.offering_id))) {
    if (seen.has(row.offering_id)) throw new Error("Oferta duplicada en el catálogo de simulación");
    seen.add(row.offering_id);
    const totalEcts = Number(row.total_ects), nominal = Math.ceil(totalEcts / annualEcts);
    const duration = scenario === "encouraging" ? Math.max(4,Math.min(6,nominal)) : nominal;
    if (!row.study_plan_id || !Number.isFinite(totalEcts) || totalEcts <= 0 || nominal < 1 || nominal > 10) {
      skipped.push({ offeringId: row.offering_id, degree: row.degree, reason: "Sin plan con ECTS válidos o duración simulada fuera de 1–10 cursos" });
      continue;
    }
    const offers = groups.get(duration) ?? [];
    offers.push({ offeringId: row.offering_id, studyPlanId: row.study_plan_id, totalEcts, degreeDurationYears: duration });
    groups.set(duration, offers);
  }
  const batches = [];
  for (const [duration, offers] of [...groups].sort(([a],[b]) => a-b)) {
    // Three distinct entry cohorts with enough observation for delayed graduation + employment.
    const latest = observationEndYear - 2 * duration - 2;
    for (let index = 0; index < offers.length; index += 10) {
      batches.push({
        offerings: offers.slice(index, index + 10), cohortSize, entryYears: hasRange ? Array.from({length:toYear-fromYear+1},(_,i)=>fromYear+i) : [latest-2, latest-1, latest],
        observationEndYear, defaultAnnualEcts: annualEcts, minimumSamples: 10, randomSeed: 42,
        employmentFollowupCoverage: .9,
        calibrationReference: scenario === "encouraging"
          ? "Escenario sintético favorable, no estadística oficial. Duración demostrativa limitada a 4–6 cursos a partir de ECTS/" + annualEcts + "; no equivale a duración oficial. Incluye proyección del curso 2026/27 cuando corresponda"
          : "Escenario sintético genérico, sin calibración oficial por centro. Duración simulada = techo(ECTS del plan / " + annualEcts + "); no es duración oficial verificada",
        calibration: { maxAttempts: scenario === "encouraging" ? 8 : 4, performanceTolerance: .08, dropoutTolerance: .08, employmentTolerance: .1 },
        ...(scenario === "encouraging" ? { scenario, preparationDistribution:{mean:.78,spread:.3}, persistenceDistribution:{mean:.86,spread:.1},
          targetAcademicPerformance:.8,targetDropoutRate:.05,targetRelatedEmploymentRate:.75 } : {}),
      });
    }
  }
  const offeringCount = batches.reduce((sum,batch) => sum + batch.offerings.length, 0);
  const cohortCount = hasRange ? toYear-fromYear+1 : 3;
  return { batches, skipped, summary: { catalogOfferings: rows.length, eligibleOfferings: offeringCount, skippedOfferings: skipped.length,
    batches: batches.length, studentsPerOffering: cohortSize * cohortCount, studentsToGenerate: offeringCount * cohortSize * cohortCount,
    scenario, cohortCount, fromYear:fromYear??null,toYear:toYear??null,
    observationEndYear, assumedAnnualEcts: annualEcts, durationIsOfficial: false } };
}

export async function generateCatalog(db, options, progress = () => {}) {
  const rows = await db`SELECT o.id AS offering_id,d.name AS degree,p.id AS study_plan_id,p.total_ects
    FROM degree_offerings o JOIN degrees d ON d.id=o.degree_id
    LEFT JOIN LATERAL (SELECT id,total_ects FROM study_plans WHERE degree_offering_id=o.id AND total_ects>0
      ORDER BY CASE status WHEN 'official' THEN 0 WHEN 'synthetic' THEN 1 ELSE 2 END,
        implementation_year DESC NULLS LAST,id LIMIT 1) p ON true ORDER BY o.id`;
  const plan = prepareCatalogSimulation(rows, options);
  progress({ preview: plan.summary, skipped: plan.skipped });
  if (options.dryRun) return { dryRun: true, ...plan.summary, skipped: plan.skipped };
  if (!plan.batches.length) throw new Error("No hay ofertas con planes válidos para simular");
  const runs = [], failed = [];
  for (let index = 0; index < plan.batches.length; index++) {
    try {
      const result = await runSimulation(db, plan.batches[index], { tag: options.tag ?? "catalog-v1", publish: options.publish === true });
      runs.push({ runId: result.runId, reused: result.reused, publishedOfferings: result.publishedOfferings ?? 0 });
      progress({ batch: index+1, totalBatches: plan.batches.length, ...runs.at(-1) });
    } catch (error) {
      failed.push({ batch: index+1, offerings: plan.batches[index].offerings.map((offer) => offer.offeringId), error: error.message });
      progress({ batch: index+1, totalBatches: plan.batches.length, error: error.message });
    }
  }
  // Audit the actual snapshots, not the target probabilities. A null KPI stays null.
  const ids = plan.batches.flatMap((batch) => batch.offerings.map((offer) => offer.offeringId));
  const coverage = options.publish ? await db`SELECT s.offering_id,s.reference_year,c.degree_duration_years,c.observation_end_year,
      count(*) FILTER (WHERE s.status='available')::integer AS available_kpis
    FROM degree_kpi_snapshots s JOIN degree_kpi_publications p ON p.offering_id=s.offering_id AND p.simulation_run_id=s.simulation_run_id
    JOIN synthetic_cohorts c ON c.id=s.cohort_id
    WHERE s.offering_id IN ${db(ids)} AND s.population='entry_year' AND s.source_type='synthetic'
    GROUP BY s.offering_id,s.reference_year,c.degree_duration_years,c.observation_end_year HAVING count(*) FILTER (WHERE s.status='available')<5
    ORDER BY s.offering_id,s.reference_year` : [];
  const cohortsAwaitingFollowup = coverage.filter((row)=>row.reference_year+row.degree_duration_years>row.observation_end_year);
  const cohortsWithMissingKpis = coverage.filter((row)=>row.reference_year+row.degree_duration_years<=row.observation_end_year);
  const outsideTargetRanges = options.publish && options.scenario === "encouraging" ? await db`
    SELECT s.offering_id,s.reference_year,s.kpi_code,s.value FROM degree_kpi_snapshots s
    JOIN degree_kpi_publications p ON p.offering_id=s.offering_id AND p.simulation_run_id=s.simulation_run_id
    WHERE s.offering_id IN ${db(ids)} AND s.population='entry_year' AND s.source_type='synthetic' AND s.status='available'
      AND ((s.kpi_code='duration' AND (s.value<4 OR s.value>6)) OR (s.kpi_code='on_time' AND (s.value<70 OR s.value>90))
        OR (s.kpi_code='dropout' AND (s.value<0 OR s.value>15)) OR (s.kpi_code IN ('performance','employment') AND (s.value<60 OR s.value>90)))
    ORDER BY s.offering_id,s.reference_year,s.kpi_code` : [];
  return { ...plan.summary, generatedOrReusedRuns: runs, failedBatches: failed, skipped: plan.skipped, cohortsWithMissingKpis, cohortsAwaitingFollowup, outsideTargetRanges };
}
