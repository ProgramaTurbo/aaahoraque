import { sql } from "drizzle-orm";
import { check, date, foreignKey, index, integer, numeric, pgTable, primaryKey, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { degreeOfferings } from "./catalog";
import { simulationRuns, syntheticCohorts } from "./academic-simulations";

export const degreeKpiSnapshots = pgTable("degree_kpi_snapshots", {
  id: uuid("id").primaryKey(),
  offeringId: uuid("offering_id").notNull().references(() => degreeOfferings.id, { onDelete: "restrict" }),
  cohortId: uuid("cohort_id").references(() => syntheticCohorts.id, { onDelete: "restrict" }),
  periodStart: date("period_start"),
  periodEnd: date("period_end"),
  kpiCode: varchar("kpi_code", { length: 30 }).notNull(),
  numerator: numeric("numerator"),
  denominator: numeric("denominator"),
  value: numeric("value"),
  unit: varchar("unit", { length: 15 }).notNull(),
  sampleSize: integer("sample_size").notNull(),
  status: varchar("status", { length: 30 }).notNull(),
  sourceType: varchar("source_type", { length: 20 }).notNull(),
  sourceReference: varchar("source_reference", { length: 1000 }),
  formulaVersion: varchar("formula_version", { length: 60 }).notNull(),
  simulationRunId: uuid("simulation_run_id").references(() => simulationRuns.id, { onDelete: "restrict" }),
  calculatedAt: timestamp("calculated_at", { withTimezone: true }).defaultNow().notNull(),
  referenceYear: integer("reference_year").notNull(),
  observationEndYear: integer("observation_end_year").notNull(),
  population: varchar("population", { length: 30 }).notNull(),
  reason: varchar("reason", { length: 500 }),
  followupKnown: integer("followup_known"),
  followupEligible: integer("followup_eligible"),
  followupCoverage: numeric("followup_coverage"),
}, (t) => [
  uniqueIndex("degree_kpi_snapshots_identity_unique").on(t.offeringId,
    sql`coalesce(${t.cohortId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
    sql`coalesce(${t.periodStart}, '0001-01-01'::date)`, sql`coalesce(${t.periodEnd}, '0001-01-01'::date)`,
    t.kpiCode, t.sourceType, t.formulaVersion, sql`coalesce(${t.simulationRunId}, '00000000-0000-0000-0000-000000000000'::uuid)`, t.population, t.referenceYear),
  index("degree_kpi_snapshots_lookup_idx").on(t.offeringId, t.simulationRunId, t.kpiCode, t.referenceYear),
  foreignKey({ columns: [t.cohortId, t.offeringId, t.simulationRunId], foreignColumns: [syntheticCohorts.id, syntheticCohorts.offeringId, syntheticCohorts.simulationRunId], name: "snapshots_cohort_identity_fk" }),
  check("degree_kpi_snapshots_status_check", sql`${t.status} IN ('available','insufficient_data','immature_cohort','unavailable')`),
  check("degree_kpi_snapshots_code_check", sql`${t.kpiCode} IN ('duration','on_time','dropout','performance','employment')`),
  check("degree_kpi_snapshots_source_check", sql`(${t.sourceType} = 'synthetic' AND ${t.simulationRunId} IS NOT NULL AND ${t.cohortId} IS NOT NULL) OR (${t.sourceType} = 'official' AND ${t.simulationRunId} IS NULL AND ${t.cohortId} IS NULL AND ${t.sourceReference} IS NOT NULL)`),
  check("degree_kpi_snapshots_value_check", sql`${t.sampleSize} >= 0 AND (${t.numerator} IS NULL OR ${t.numerator} >= 0) AND (${t.denominator} IS NULL OR ${t.denominator} >= 0)
    AND ((${t.status} = 'available' AND ${t.value} IS NOT NULL AND ${t.denominator} IS NOT NULL AND ${t.denominator} > 0 AND ${t.numerator} IS NOT NULL)
      OR (${t.status} <> 'available' AND ${t.value} IS NULL))
    AND (${t.value} IS NULL OR (${t.kpiCode} = 'duration' AND ${t.value} > 0 AND ${t.unit} = 'years') OR (${t.kpiCode} <> 'duration' AND ${t.value} BETWEEN 0 AND 100 AND ${t.unit} = 'percent'))
    AND ((${t.kpiCode} = 'duration' AND ${t.unit} = 'years') OR (${t.kpiCode} <> 'duration' AND ${t.unit} = 'percent'))
    AND (${t.value} IS NULL OR ${t.value} NOT IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric))
    AND (${t.numerator} IS NULL OR ${t.numerator} NOT IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric))
    AND (${t.denominator} IS NULL OR ${t.denominator} NOT IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric))
    AND (${t.kpiCode} = 'duration' OR ${t.numerator} <= ${t.denominator})`),
  check("degree_kpi_followup_check", sql`(${t.followupKnown} IS NULL AND ${t.followupEligible} IS NULL AND ${t.followupCoverage} IS NULL)
    OR (${t.followupKnown} IS NOT NULL AND ${t.followupEligible} IS NOT NULL AND ${t.followupEligible} >= 0
      AND ${t.followupKnown} BETWEEN 0 AND ${t.followupEligible}
      AND ((${t.followupEligible} = 0 AND ${t.followupCoverage} IS NULL)
        OR (${t.followupEligible} > 0 AND ${t.followupCoverage} IS NOT NULL AND ${t.followupCoverage} BETWEEN 0 AND 100)))`),
]);

export const degreeKpiPublications = pgTable("degree_kpi_publications", {
  offeringId: uuid("offering_id").notNull().references(() => degreeOfferings.id, { onDelete: "restrict" }),
  sourceType: varchar("source_type", { length: 20 }).notNull().default("synthetic"),
  simulationRunId: uuid("simulation_run_id").notNull().references(() => simulationRuns.id, { onDelete: "restrict" }),
  publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  primaryKey({ columns: [t.offeringId, t.sourceType] }),
  check("degree_kpi_publications_source_check", sql`${t.sourceType} = 'synthetic'`),
]);
