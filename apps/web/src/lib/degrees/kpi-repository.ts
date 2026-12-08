import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import type { KpiCode, KpiSnapshot, KpiStatus } from "./kpi-model";

type SnapshotRow = {
  degree_duration_years: number | null; id: string; offering_id: string; cohort_id: string | null; period_start: string | null; period_end: string | null;
  kpi_code: KpiCode; numerator: string | null; denominator: string | null; value: string | null; unit: "years" | "percent";
  sample_size: number; status: KpiStatus; source_type: "synthetic" | "official"; source_reference: string | null;
  formula_version: string; simulation_run_id: string | null; calculated_at: Date;
  reference_year: number; observation_end_year: number; population: string; reason: string | null;
  followup_known: number | null; followup_eligible: number | null; followup_coverage: string | null;
};
function snapshotDto(row: SnapshotRow): KpiSnapshot {
  const numeric = (value: string | null) => value === null ? null : Number(value);
  const dateOnly = (value: string | Date | null) => value instanceof Date ? value.toISOString().slice(0, 10) : value;
  return {
    theoreticalYears: row.degree_duration_years, id: row.id, offeringId: row.offering_id, cohortId: row.cohort_id, periodStart: dateOnly(row.period_start), periodEnd: dateOnly(row.period_end),
    kpiCode: row.kpi_code, numerator: numeric(row.numerator), denominator: numeric(row.denominator), value: numeric(row.value),
    unit: row.unit, sampleSize: row.sample_size, status: row.status, sourceType: row.source_type, sourceReference: row.source_reference,
    formulaVersion: row.formula_version, simulationRunId: row.simulation_run_id, calculatedAt: new Date(row.calculated_at).toISOString(),
    referenceYear: row.reference_year, observationEndYear: row.observation_end_year, population: row.population, reason: row.reason,
    followupKnown: row.followup_known, followupEligible: row.followup_eligible, followupCoverage: numeric(row.followup_coverage),
  };
}
export async function getDegreeKpis(offeringId: string, source: "synthetic" | "official", requestedYear: number | undefined, page: number) {
  const [offering] = await db.execute<{ id: string; degree_id: string; degree: string; university: string; center: string | null }>(sql`
    SELECT o.id,o.degree_id,d.name AS degree,u.official_name AS university,c.official_name AS center
    FROM degree_offerings o JOIN degrees d ON d.id=o.degree_id JOIN universities u ON u.id=o.university_id
    LEFT JOIN academic_centers c ON c.id=o.academic_center_id WHERE o.id=${offeringId}::uuid
  `);
  if (!offering) return null;
  const available = await db.execute<{ reference_year: number }>(sql`
    SELECT s.reference_year,bool_or(s.kpi_code='on_time' AND s.status='available') AS mature,
      count(DISTINCT s.kpi_code) FILTER (WHERE s.status='available')=5 AS complete FROM degree_kpi_snapshots s
    LEFT JOIN degree_kpi_publications p ON p.offering_id=s.offering_id AND p.source_type=s.source_type
    WHERE s.offering_id=${offeringId}::uuid AND s.source_type=${source} AND s.population='entry_year'
      AND (${source}='official' OR s.simulation_run_id=p.simulation_run_id)
    GROUP BY s.reference_year ORDER BY complete DESC,mature DESC,s.reference_year DESC LIMIT 50
  `);
  const referenceYear = requestedYear ?? available[0]?.reference_year;
  const [calibration] = source === "synthetic" && referenceYear !== undefined ? await db.execute<{ converged: boolean; attempts: number }>(sql`
    SELECT (report->>'converged')::boolean AS converged,jsonb_array_length(report->'attempts') AS attempts
    FROM degree_kpi_publications p JOIN simulation_runs r ON r.id=p.simulation_run_id,
      jsonb_array_elements(r.config_json->'report') report
    WHERE p.offering_id=${offeringId}::uuid AND report->>'offeringId'=${offeringId}
      AND (report->>'entryYear')::integer=${referenceYear} LIMIT 1
  `) : [];
  const selectedRows = referenceYear === undefined ? [] : await db.execute<SnapshotRow>(sql`
    SELECT DISTINCT ON (s.kpi_code) s.*,c.degree_duration_years FROM degree_kpi_snapshots s
    LEFT JOIN synthetic_cohorts c ON c.id=s.cohort_id
    LEFT JOIN degree_kpi_publications p ON p.offering_id=s.offering_id AND p.source_type=s.source_type
    WHERE s.offering_id=${offeringId}::uuid AND s.source_type=${source} AND s.population='entry_year'
      AND s.reference_year=${referenceYear} AND (${source}='official' OR s.simulation_run_id=p.simulation_run_id)
    ORDER BY s.kpi_code,s.calculated_at DESC,s.id DESC
  `);
  const comparisons = await db.execute<{ id: string; degree: string; university: string; center: string | null }>(sql`
    SELECT o.id,d.name AS degree,u.official_name AS university,c.official_name AS center FROM degree_offerings o
    JOIN degrees d ON d.id=o.degree_id JOIN universities u ON u.id=o.university_id
    LEFT JOIN academic_centers c ON c.id=o.academic_center_id
    LEFT JOIN degree_kpi_publications p ON p.offering_id=o.id AND p.source_type=${source}
    WHERE o.degree_id=${offering.degree_id}::uuid
    ORDER BY EXISTS (SELECT 1 FROM degree_kpi_snapshots s WHERE s.offering_id=o.id AND s.source_type=${source}
      AND s.reference_year=${referenceYear ?? null}::integer AND s.population='entry_year'
      AND (${source}='official' OR s.simulation_run_id=p.simulation_run_id)) DESC,
      u.official_name,c.official_name,o.id LIMIT 13 OFFSET ${(page - 1) * 12}
  `);
  const ids = comparisons.slice(0, 12).map(({ id }) => id);
  const comparisonRows = referenceYear === undefined || !ids.length ? [] : await db.execute<SnapshotRow>(sql`
    SELECT DISTINCT ON (s.offering_id,s.kpi_code) s.*,c.degree_duration_years FROM degree_kpi_snapshots s
    LEFT JOIN synthetic_cohorts c ON c.id=s.cohort_id
    LEFT JOIN degree_kpi_publications p ON p.offering_id=s.offering_id AND p.source_type=s.source_type
    WHERE s.offering_id IN (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`,`)})
      AND s.source_type=${source} AND s.reference_year=${referenceYear} AND s.population='entry_year'
      AND (${source}='official' OR s.simulation_run_id=p.simulation_run_id)
    ORDER BY s.offering_id,s.kpi_code,s.calculated_at DESC,s.id DESC
  `);
  const historyRows = await db.execute<SnapshotRow & { entry_year: number | null }>(sql`
    SELECT s.*,c.entry_year,c.degree_duration_years FROM degree_kpi_snapshots s
    LEFT JOIN synthetic_cohorts c ON c.id=s.cohort_id
    LEFT JOIN degree_kpi_publications p ON p.offering_id=s.offering_id AND p.source_type=s.source_type
    WHERE s.offering_id=${offeringId}::uuid AND s.source_type=${source}
      AND (${source}='official' OR s.simulation_run_id=p.simulation_run_id)
    ORDER BY s.population,s.reference_year,c.entry_year,s.kpi_code LIMIT 1501
  `);
  return {
    offering, source, calibration: calibration ?? null, referenceYear: referenceYear ?? null, availableYears: available.map(({ reference_year }) => reference_year),
    snapshots: selectedRows.map(snapshotDto),
    comparisons: comparisons.slice(0, 12).map((item) => ({ ...item, snapshots: comparisonRows.filter((row) => row.offering_id === item.id).map(snapshotDto) })),
    page, hasMore: comparisons.length > 12,
    historyTruncated: historyRows.length > 1500,
    history: historyRows.slice(0, 1500).map((row) => ({ ...snapshotDto(row), entryYear: row.entry_year })),
  };
}
export type DegreeKpiResponse = NonNullable<Awaited<ReturnType<typeof getDegreeKpis>>>;

/** Batch read for the concrete offers shown in the selected province. No aggregation of centres. */
export async function getOfferingComparisonKpis(ids: string[], source: "synthetic" | "official", year: number, database: Pick<typeof db, "execute"> = db, historyOfferingIds: string[] = ids) {
  const selectedRows = await database.execute<SnapshotRow>(sql`
    SELECT DISTINCT ON (s.offering_id,s.kpi_code) s.*,c.degree_duration_years FROM degree_kpi_snapshots s
    LEFT JOIN synthetic_cohorts c ON c.id=s.cohort_id
    LEFT JOIN degree_kpi_publications p ON p.offering_id=s.offering_id AND p.source_type=s.source_type
    WHERE s.offering_id IN (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`,`)}) AND s.source_type=${source}
      AND s.population='entry_year' AND s.reference_year=${year}
      AND (${source}='official' OR s.simulation_run_id=p.simulation_run_id)
    ORDER BY s.offering_id,s.kpi_code,s.calculated_at DESC,s.id DESC
  `);
  const historyRows = await database.execute<SnapshotRow & { entry_year: number | null }>(sql`
    SELECT DISTINCT ON (s.offering_id,s.population,s.reference_year,c.entry_year,s.kpi_code)
      s.*,c.entry_year,c.degree_duration_years FROM degree_kpi_snapshots s
    LEFT JOIN synthetic_cohorts c ON c.id=s.cohort_id
    LEFT JOIN degree_kpi_publications p ON p.offering_id=s.offering_id AND p.source_type=s.source_type
    WHERE s.offering_id IN (${sql.join(historyOfferingIds.map((id) => sql`${id}::uuid`), sql`,`)}) AND s.source_type=${source}
      AND (${source}='official' OR s.simulation_run_id=p.simulation_run_id)
    ORDER BY s.offering_id,s.population,s.reference_year,c.entry_year,s.kpi_code,s.calculated_at DESC,s.id DESC LIMIT 20001
  `);
  const rows = historyRows.slice(0, 20000);
  return {
    referenceYear: year, source, historyTruncated: historyRows.length > 20000,
    snapshots: selectedRows.map(snapshotDto),
    history: rows.map((row) => ({ ...snapshotDto(row), entryYear: row.entry_year })),
  };
}
export type OfferingComparisonKpis = Awaited<ReturnType<typeof getOfferingComparisonKpis>>;
