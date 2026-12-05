ALTER TABLE "synthetic_students" DROP CONSTRAINT "synthetic_students_longitudinal_check";--> statement-breakpoint
ALTER TABLE "degree_kpi_snapshots" DROP CONSTRAINT "degree_kpi_snapshots_value_check";--> statement-breakpoint
ALTER TABLE "degree_kpi_snapshots" DROP CONSTRAINT "degree_kpi_followup_check";--> statement-breakpoint
ALTER TABLE "synthetic_students" ADD CONSTRAINT "synthetic_students_longitudinal_check" CHECK ("synthetic_students"."cohort_id" IS NULL OR
      ("synthetic_students"."entry_year" = "synthetic_students"."admission_year" AND "synthetic_students"."entry_year" IS NOT NULL
      AND "synthetic_students"."academic_status" IS NOT NULL AND "synthetic_students"."academic_status" IN ('active','graduated','transferred','inactive')
      AND "synthetic_students"."latent_preparation" BETWEEN 0 AND 1 AND "synthetic_students"."latent_preparation" IS NOT NULL
      AND "synthetic_students"."latent_persistence" BETWEEN 0 AND 1 AND "synthetic_students"."latent_persistence" IS NOT NULL
      AND (("synthetic_students"."academic_status" = 'graduated' AND "synthetic_students"."graduation_year" >= "synthetic_students"."entry_year" AND "synthetic_students"."graduation_year" IS NOT NULL)
        OR ("synthetic_students"."academic_status" <> 'graduated' AND "synthetic_students"."graduation_year" IS NULL))
      AND ("synthetic_students"."exit_reason" IS NULL OR "synthetic_students"."exit_reason" IN ('degree_change','university_exit','interruption'))));--> statement-breakpoint
ALTER TABLE "degree_kpi_snapshots" ADD CONSTRAINT "degree_kpi_snapshots_value_check" CHECK ("degree_kpi_snapshots"."sample_size" >= 0 AND ("degree_kpi_snapshots"."numerator" IS NULL OR "degree_kpi_snapshots"."numerator" >= 0) AND ("degree_kpi_snapshots"."denominator" IS NULL OR "degree_kpi_snapshots"."denominator" >= 0)
    AND (("degree_kpi_snapshots"."status" = 'available' AND "degree_kpi_snapshots"."value" IS NOT NULL AND "degree_kpi_snapshots"."denominator" IS NOT NULL AND "degree_kpi_snapshots"."denominator" > 0 AND "degree_kpi_snapshots"."numerator" IS NOT NULL)
      OR ("degree_kpi_snapshots"."status" <> 'available' AND "degree_kpi_snapshots"."value" IS NULL))
    AND ("degree_kpi_snapshots"."value" IS NULL OR ("degree_kpi_snapshots"."kpi_code" = 'duration' AND "degree_kpi_snapshots"."value" > 0 AND "degree_kpi_snapshots"."unit" = 'years') OR ("degree_kpi_snapshots"."kpi_code" <> 'duration' AND "degree_kpi_snapshots"."value" BETWEEN 0 AND 100 AND "degree_kpi_snapshots"."unit" = 'percent'))
    AND (("degree_kpi_snapshots"."kpi_code" = 'duration' AND "degree_kpi_snapshots"."unit" = 'years') OR ("degree_kpi_snapshots"."kpi_code" <> 'duration' AND "degree_kpi_snapshots"."unit" = 'percent'))
    AND ("degree_kpi_snapshots"."value" IS NULL OR "degree_kpi_snapshots"."value" NOT IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric))
    AND ("degree_kpi_snapshots"."numerator" IS NULL OR "degree_kpi_snapshots"."numerator" NOT IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric))
    AND ("degree_kpi_snapshots"."denominator" IS NULL OR "degree_kpi_snapshots"."denominator" NOT IN ('NaN'::numeric,'Infinity'::numeric,'-Infinity'::numeric))
    AND ("degree_kpi_snapshots"."kpi_code" = 'duration' OR "degree_kpi_snapshots"."numerator" <= "degree_kpi_snapshots"."denominator"));--> statement-breakpoint
ALTER TABLE "degree_kpi_snapshots" ADD CONSTRAINT "degree_kpi_followup_check" CHECK (("degree_kpi_snapshots"."followup_known" IS NULL AND "degree_kpi_snapshots"."followup_eligible" IS NULL AND "degree_kpi_snapshots"."followup_coverage" IS NULL)
    OR ("degree_kpi_snapshots"."followup_known" IS NOT NULL AND "degree_kpi_snapshots"."followup_eligible" IS NOT NULL AND "degree_kpi_snapshots"."followup_eligible" >= 0
      AND "degree_kpi_snapshots"."followup_known" BETWEEN 0 AND "degree_kpi_snapshots"."followup_eligible"
      AND (("degree_kpi_snapshots"."followup_eligible" = 0 AND "degree_kpi_snapshots"."followup_coverage" IS NULL)
        OR ("degree_kpi_snapshots"."followup_eligible" > 0 AND "degree_kpi_snapshots"."followup_coverage" IS NOT NULL AND "degree_kpi_snapshots"."followup_coverage" BETWEEN 0 AND 100))));