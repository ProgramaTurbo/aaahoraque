import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, numeric, pgTable, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { degreeOfferings, studyPlans } from "./catalog";

export const simulationRuns = pgTable("simulation_runs", {
  id: uuid("id").primaryKey(),
  seed: integer("seed").notNull(),
  generatorVersion: varchar("generator_version", { length: 60 }).notNull(),
  configJson: jsonb("config_json").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  status: varchar("status", { length: 20 }).notNull(),
  dataSource: varchar("data_source", { length: 30 }).notNull().default("synthetic"),
  error: varchar("error", { length: 1000 }),
}, (t) => [
  check("simulation_runs_status_check", sql`${t.status} IN ('running','completed','failed')`),
  check("simulation_runs_source_check", sql`${t.dataSource} = 'synthetic'`),
  check("simulation_runs_completed_check", sql`(${t.status} = 'completed') = (${t.completedAt} IS NOT NULL)`),
]);

export const syntheticCohorts = pgTable("synthetic_cohorts", {
  id: uuid("id").primaryKey(),
  offeringId: uuid("offering_id").notNull().references(() => degreeOfferings.id, { onDelete: "restrict" }),
  studyPlanId: uuid("study_plan_id").notNull().references(() => studyPlans.id, { onDelete: "restrict" }),
  simulationRunId: uuid("simulation_run_id").notNull().references(() => simulationRuns.id, { onDelete: "restrict" }),
  entryYear: integer("entry_year").notNull(),
  studentCount: integer("student_count").notNull(),
  observationEndYear: integer("observation_end_year").notNull(),
  degreeDurationYears: integer("degree_duration_years").notNull(),
  totalEcts: numeric("total_ects", { precision: 8, scale: 2 }).notNull(),
}, (t) => [
  uniqueIndex("synthetic_cohorts_identity_unique").on(t.offeringId, t.simulationRunId, t.entryYear),
  uniqueIndex("synthetic_cohorts_parent_unique").on(t.id, t.offeringId, t.simulationRunId),
  index("synthetic_cohorts_run_idx").on(t.simulationRunId),
  check("synthetic_cohorts_values_check", sql`${t.studentCount} > 0 AND ${t.observationEndYear} >= ${t.entryYear} AND ${t.degreeDurationYears} > 0 AND ${t.totalEcts} > 0`),
]);
