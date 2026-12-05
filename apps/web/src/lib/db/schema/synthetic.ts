import { sql } from "drizzle-orm";
import { syntheticCohorts } from "./academic-simulations";

import {
  pgTable,
  check,
  jsonb,
  date,
  uuid,
  varchar,
  integer,
  numeric,
  boolean,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

import { studyPlans, subjects } from "./catalog";

// Estudiantes exclusivamente sintéticos.
// No almacena datos personales de alumnos reales.
export const syntheticStudents = pgTable(
  "synthetic_students",
  {
    id: uuid("id").primaryKey(),

    cohortId: uuid("cohort_id").references(() => syntheticCohorts.id, { onDelete: "restrict" }),
    entryYear: integer("entry_year"),
    graduationYear: integer("graduation_year"),
    academicStatus: varchar("academic_status", { length: 20 }),
    lastEnrolledYear: integer("last_enrolled_year"),
    exitReason: varchar("exit_reason", { length: 30 }),
    latentPreparation: numeric("latent_preparation"),
    latentPersistence: numeric("latent_persistence"),
    studyPlanId: uuid("study_plan_id")
      .notNull()
      .references(() => studyPlans.id, { onDelete: "restrict" }),

    syntheticCode: varchar("synthetic_code", {
      length: 50,
    }).notNull(),

    admissionYear: integer("admission_year").notNull(),

    generatorVersion: varchar("generator_version", {
      length: 40,
    }).notNull(),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("synthetic_students_code_unique")
      .on(table.syntheticCode),

    index("synthetic_students_cohort_idx").on(table.cohortId),
    check("synthetic_students_longitudinal_check", sql`${table.cohortId} IS NULL OR
      (${table.entryYear} = ${table.admissionYear} AND ${table.entryYear} IS NOT NULL
      AND ${table.academicStatus} IS NOT NULL AND ${table.academicStatus} IN ('active','graduated','transferred','inactive')
      AND ${table.latentPreparation} BETWEEN 0 AND 1 AND ${table.latentPreparation} IS NOT NULL
      AND ${table.latentPersistence} BETWEEN 0 AND 1 AND ${table.latentPersistence} IS NOT NULL
      AND ((${table.academicStatus} = 'graduated' AND ${table.graduationYear} >= ${table.entryYear} AND ${table.graduationYear} IS NOT NULL)
        OR (${table.academicStatus} <> 'graduated' AND ${table.graduationYear} IS NULL))
      AND (${table.exitReason} IS NULL OR ${table.exitReason} IN ('degree_change','university_exit','interruption')))`),
    index("synthetic_students_plan_idx")
      .on(table.studyPlanId),
  ]
);

// Resultados académicos generados artificialmente.
export const syntheticAcademicResults = pgTable(
  "synthetic_academic_results",
  {
    id: uuid("id").primaryKey(),

    studentId: uuid("student_id")
      .notNull()
      .references(() => syntheticStudents.id, {
        onDelete: "restrict",
      }),

    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, {
        onDelete: "restrict",
      }),

    academicYear: varchar("academic_year", {
      length: 9,
    }).notNull(),

    attempt: integer("attempt").notNull(),

    grade: numeric("grade", {
      precision: 4,
      scale: 2,
    }).notNull(),

    passed: boolean("passed").notNull(),

    generatorVersion: varchar("generator_version", {
      length: 40,
    }).notNull(),
  },
  (table) => [
    uniqueIndex("synthetic_results_student_subject_unique")
      .on(table.studentId, table.subjectId),

    index("synthetic_results_subject_idx")
      .on(table.subjectId),

    index("synthetic_results_year_idx")
      .on(table.academicYear),
  ]
);


export const studentEnrollments = pgTable("student_enrollments", {
  id: uuid("id").primaryKey(),
  studentId: uuid("student_id").notNull().references(() => syntheticStudents.id, { onDelete: "restrict" }),
  academicYear: integer("academic_year").notNull(),
  creditsEnrolled: numeric("credits_enrolled", { precision: 8, scale: 2 }).notNull(),
  creditsPassed: numeric("credits_passed", { precision: 8, scale: 2 }).notNull(),
  creditsRecognized: numeric("credits_recognized", { precision: 8, scale: 2 }).notNull(),
  enrollmentStatus: varchar("enrollment_status", { length: 20 }).notNull(),
  creditBlocks: jsonb("credit_blocks").$type<{ id: string; ects: number }[]>().notNull().default([]),
}, (t) => [
  uniqueIndex("student_enrollments_year_unique").on(t.studentId, t.academicYear),
  check("student_enrollments_credits_check", sql`${t.creditsEnrolled} > 0 AND ${t.creditsRecognized} >= 0 AND ${t.creditsRecognized} <= ${t.creditsEnrolled} AND ${t.creditsPassed} >= 0 AND ${t.creditsPassed} <= ${t.creditsEnrolled} - ${t.creditsRecognized}`),
  check("student_enrollments_status_check", sql`${t.enrollmentStatus} = 'enrolled'`),
]);

export const studentEmployment = pgTable("student_employment", {
  id: uuid("id").primaryKey(),
  studentId: uuid("student_id").notNull().references(() => syntheticStudents.id, { onDelete: "restrict" }),
  observationDate: date("observation_date").notNull(),
  monthsSinceGraduation: integer("months_since_graduation").notNull(),
  employmentStatus: varchar("employment_status", { length: 20 }).notNull(),
  jobRelatedToDegree: boolean("job_related_to_degree"),
  employmentDataKnown: boolean("employment_data_known").notNull(),
}, (t) => [
  uniqueIndex("student_employment_observation_unique").on(t.studentId, t.observationDate),
  check("student_employment_status_check", sql`${t.monthsSinceGraduation} > 0 AND ((NOT ${t.employmentDataKnown} AND ${t.employmentStatus} = 'unknown' AND ${t.jobRelatedToDegree} IS NULL)
    OR (${t.employmentDataKnown} AND ((${t.employmentStatus} = 'employed' AND ${t.jobRelatedToDegree} IS NOT NULL) OR (${t.employmentStatus} = 'unemployed' AND ${t.jobRelatedToDegree} IS NULL))))`),
]);
