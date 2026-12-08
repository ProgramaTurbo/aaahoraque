CREATE TABLE "student_employment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"student_id" uuid NOT NULL,
	"observation_date" date NOT NULL,
	"months_since_graduation" integer NOT NULL,
	"employment_status" varchar(20) NOT NULL,
	"job_related_to_degree" boolean,
	"employment_data_known" boolean NOT NULL,
	CONSTRAINT "student_employment_status_check" CHECK ("student_employment"."months_since_graduation" > 0 AND ((NOT "student_employment"."employment_data_known" AND "student_employment"."employment_status" = 'unknown' AND "student_employment"."job_related_to_degree" IS NULL)
    OR ("student_employment"."employment_data_known" AND (("student_employment"."employment_status" = 'employed' AND "student_employment"."job_related_to_degree" IS NOT NULL) OR ("student_employment"."employment_status" = 'unemployed' AND "student_employment"."job_related_to_degree" IS NULL)))))
);
--> statement-breakpoint
CREATE TABLE "student_enrollments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"student_id" uuid NOT NULL,
	"academic_year" integer NOT NULL,
	"credits_enrolled" numeric(8, 2) NOT NULL,
	"credits_passed" numeric(8, 2) NOT NULL,
	"credits_recognized" numeric(8, 2) NOT NULL,
	"enrollment_status" varchar(20) NOT NULL,
	"credit_blocks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "student_enrollments_credits_check" CHECK ("student_enrollments"."credits_enrolled" > 0 AND "student_enrollments"."credits_recognized" >= 0 AND "student_enrollments"."credits_recognized" <= "student_enrollments"."credits_enrolled" AND "student_enrollments"."credits_passed" >= 0 AND "student_enrollments"."credits_passed" <= "student_enrollments"."credits_enrolled" - "student_enrollments"."credits_recognized"),
	CONSTRAINT "student_enrollments_status_check" CHECK ("student_enrollments"."enrollment_status" = 'enrolled')
);
--> statement-breakpoint
CREATE TABLE "simulation_runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"seed" integer NOT NULL,
	"generator_version" varchar(60) NOT NULL,
	"config_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"status" varchar(20) NOT NULL,
	"data_source" varchar(30) DEFAULT 'synthetic' NOT NULL,
	"error" varchar(1000),
	CONSTRAINT "simulation_runs_status_check" CHECK ("simulation_runs"."status" IN ('running','completed','failed')),
	CONSTRAINT "simulation_runs_source_check" CHECK ("simulation_runs"."data_source" = 'synthetic'),
	CONSTRAINT "simulation_runs_completed_check" CHECK (("simulation_runs"."status" = 'completed') = ("simulation_runs"."completed_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "synthetic_cohorts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"offering_id" uuid NOT NULL,
	"study_plan_id" uuid NOT NULL,
	"simulation_run_id" uuid NOT NULL,
	"entry_year" integer NOT NULL,
	"student_count" integer NOT NULL,
	"observation_end_year" integer NOT NULL,
	"degree_duration_years" integer NOT NULL,
	"total_ects" numeric(8, 2) NOT NULL,
	CONSTRAINT "synthetic_cohorts_values_check" CHECK ("synthetic_cohorts"."student_count" > 0 AND "synthetic_cohorts"."observation_end_year" >= "synthetic_cohorts"."entry_year" AND "synthetic_cohorts"."degree_duration_years" > 0 AND "synthetic_cohorts"."total_ects" > 0)
);
--> statement-breakpoint
CREATE TABLE "degree_kpi_publications" (
	"offering_id" uuid NOT NULL,
	"source_type" varchar(20) DEFAULT 'synthetic' NOT NULL,
	"simulation_run_id" uuid NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "degree_kpi_publications_offering_id_source_type_pk" PRIMARY KEY("offering_id","source_type"),
	CONSTRAINT "degree_kpi_publications_source_check" CHECK ("degree_kpi_publications"."source_type" = 'synthetic')
);
--> statement-breakpoint
CREATE TABLE "degree_kpi_snapshots" (
	"id" uuid PRIMARY KEY NOT NULL,
	"offering_id" uuid NOT NULL,
	"cohort_id" uuid,
	"period_start" date,
	"period_end" date,
	"kpi_code" varchar(30) NOT NULL,
	"numerator" numeric,
	"denominator" numeric,
	"value" numeric,
	"unit" varchar(15) NOT NULL,
	"sample_size" integer NOT NULL,
	"status" varchar(30) NOT NULL,
	"source_type" varchar(20) NOT NULL,
	"source_reference" varchar(1000),
	"formula_version" varchar(60) NOT NULL,
	"simulation_run_id" uuid,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reference_year" integer NOT NULL,
	"observation_end_year" integer NOT NULL,
	"population" varchar(30) NOT NULL,
	"reason" varchar(500),
	"followup_known" integer,
	"followup_eligible" integer,
	"followup_coverage" numeric,
	CONSTRAINT "degree_kpi_snapshots_status_check" CHECK ("degree_kpi_snapshots"."status" IN ('available','insufficient_data','immature_cohort','unavailable')),
	CONSTRAINT "degree_kpi_snapshots_code_check" CHECK ("degree_kpi_snapshots"."kpi_code" IN ('duration','on_time','dropout','performance','employment')),
	CONSTRAINT "degree_kpi_snapshots_source_check" CHECK (("degree_kpi_snapshots"."source_type" = 'synthetic' AND "degree_kpi_snapshots"."simulation_run_id" IS NOT NULL AND "degree_kpi_snapshots"."cohort_id" IS NOT NULL) OR ("degree_kpi_snapshots"."source_type" = 'official' AND "degree_kpi_snapshots"."simulation_run_id" IS NULL AND "degree_kpi_snapshots"."cohort_id" IS NULL AND "degree_kpi_snapshots"."source_reference" IS NOT NULL)),
	CONSTRAINT "degree_kpi_snapshots_value_check" CHECK ("degree_kpi_snapshots"."sample_size" >= 0 AND ("degree_kpi_snapshots"."numerator" IS NULL OR "degree_kpi_snapshots"."numerator" >= 0) AND ("degree_kpi_snapshots"."denominator" IS NULL OR "degree_kpi_snapshots"."denominator" >= 0)
    AND (("degree_kpi_snapshots"."status" = 'available' AND "degree_kpi_snapshots"."value" IS NOT NULL AND "degree_kpi_snapshots"."denominator" > 0 AND "degree_kpi_snapshots"."numerator" IS NOT NULL)
      OR ("degree_kpi_snapshots"."status" <> 'available' AND "degree_kpi_snapshots"."value" IS NULL))
    AND ("degree_kpi_snapshots"."value" IS NULL OR ("degree_kpi_snapshots"."kpi_code" = 'duration' AND "degree_kpi_snapshots"."value" > 0 AND "degree_kpi_snapshots"."unit" = 'years') OR ("degree_kpi_snapshots"."kpi_code" <> 'duration' AND "degree_kpi_snapshots"."value" BETWEEN 0 AND 100 AND "degree_kpi_snapshots"."unit" = 'percent'))
    AND ("degree_kpi_snapshots"."kpi_code" = 'duration' OR "degree_kpi_snapshots"."numerator" <= "degree_kpi_snapshots"."denominator")),
	CONSTRAINT "degree_kpi_followup_check" CHECK (("degree_kpi_snapshots"."followup_coverage" IS NULL OR "degree_kpi_snapshots"."followup_coverage" BETWEEN 0 AND 100) AND ("degree_kpi_snapshots"."followup_known" IS NULL OR "degree_kpi_snapshots"."followup_known" BETWEEN 0 AND "degree_kpi_snapshots"."followup_eligible"))
);
--> statement-breakpoint
ALTER TABLE "synthetic_students" ADD COLUMN "cohort_id" uuid;--> statement-breakpoint
ALTER TABLE "synthetic_students" ADD COLUMN "entry_year" integer;--> statement-breakpoint
ALTER TABLE "synthetic_students" ADD COLUMN "graduation_year" integer;--> statement-breakpoint
ALTER TABLE "synthetic_students" ADD COLUMN "academic_status" varchar(20);--> statement-breakpoint
ALTER TABLE "synthetic_students" ADD COLUMN "last_enrolled_year" integer;--> statement-breakpoint
ALTER TABLE "synthetic_students" ADD COLUMN "exit_reason" varchar(30);--> statement-breakpoint
ALTER TABLE "synthetic_students" ADD COLUMN "latent_preparation" numeric;--> statement-breakpoint
ALTER TABLE "synthetic_students" ADD COLUMN "latent_persistence" numeric;--> statement-breakpoint
ALTER TABLE "student_employment" ADD CONSTRAINT "student_employment_student_id_synthetic_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."synthetic_students"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_student_id_synthetic_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."synthetic_students"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "synthetic_cohorts" ADD CONSTRAINT "synthetic_cohorts_offering_id_degree_offerings_id_fk" FOREIGN KEY ("offering_id") REFERENCES "public"."degree_offerings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "synthetic_cohorts" ADD CONSTRAINT "synthetic_cohorts_study_plan_id_study_plans_id_fk" FOREIGN KEY ("study_plan_id") REFERENCES "public"."study_plans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "synthetic_cohorts" ADD CONSTRAINT "synthetic_cohorts_simulation_run_id_simulation_runs_id_fk" FOREIGN KEY ("simulation_run_id") REFERENCES "public"."simulation_runs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "degree_kpi_publications" ADD CONSTRAINT "degree_kpi_publications_offering_id_degree_offerings_id_fk" FOREIGN KEY ("offering_id") REFERENCES "public"."degree_offerings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "degree_kpi_publications" ADD CONSTRAINT "degree_kpi_publications_simulation_run_id_simulation_runs_id_fk" FOREIGN KEY ("simulation_run_id") REFERENCES "public"."simulation_runs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "degree_kpi_snapshots" ADD CONSTRAINT "degree_kpi_snapshots_offering_id_degree_offerings_id_fk" FOREIGN KEY ("offering_id") REFERENCES "public"."degree_offerings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "degree_kpi_snapshots" ADD CONSTRAINT "degree_kpi_snapshots_cohort_id_synthetic_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."synthetic_cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "degree_kpi_snapshots" ADD CONSTRAINT "degree_kpi_snapshots_simulation_run_id_simulation_runs_id_fk" FOREIGN KEY ("simulation_run_id") REFERENCES "public"."simulation_runs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "synthetic_cohorts_parent_unique" ON "synthetic_cohorts" USING btree ("id","offering_id","simulation_run_id");--> statement-breakpoint
ALTER TABLE "degree_kpi_snapshots" ADD CONSTRAINT "snapshots_cohort_identity_fk" FOREIGN KEY ("cohort_id","offering_id","simulation_run_id") REFERENCES "public"."synthetic_cohorts"("id","offering_id","simulation_run_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "student_employment_observation_unique" ON "student_employment" USING btree ("student_id","observation_date");--> statement-breakpoint
CREATE UNIQUE INDEX "student_enrollments_year_unique" ON "student_enrollments" USING btree ("student_id","academic_year");--> statement-breakpoint
CREATE UNIQUE INDEX "synthetic_cohorts_identity_unique" ON "synthetic_cohorts" USING btree ("offering_id","simulation_run_id","entry_year");--> statement-breakpoint
CREATE INDEX "synthetic_cohorts_run_idx" ON "synthetic_cohorts" USING btree ("simulation_run_id");--> statement-breakpoint
CREATE UNIQUE INDEX "degree_kpi_snapshots_identity_unique" ON "degree_kpi_snapshots" USING btree ("offering_id",coalesce("cohort_id", '00000000-0000-0000-0000-000000000000'::uuid),coalesce("period_start", '0001-01-01'::date),coalesce("period_end", '0001-01-01'::date),"kpi_code","source_type","formula_version",coalesce("simulation_run_id", '00000000-0000-0000-0000-000000000000'::uuid),"population","reference_year");--> statement-breakpoint
CREATE INDEX "degree_kpi_snapshots_lookup_idx" ON "degree_kpi_snapshots" USING btree ("offering_id","simulation_run_id","kpi_code","reference_year");--> statement-breakpoint
ALTER TABLE "synthetic_students" ADD CONSTRAINT "synthetic_students_cohort_id_synthetic_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."synthetic_cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "synthetic_students_cohort_idx" ON "synthetic_students" USING btree ("cohort_id");--> statement-breakpoint
ALTER TABLE "synthetic_students" ADD CONSTRAINT "synthetic_students_longitudinal_check" CHECK ("synthetic_students"."cohort_id" IS NULL OR
      ("synthetic_students"."entry_year" = "synthetic_students"."admission_year" AND "synthetic_students"."entry_year" IS NOT NULL
      AND "synthetic_students"."academic_status" IS NOT NULL AND "synthetic_students"."academic_status" IN ('active','graduated','transferred','inactive')
      AND "synthetic_students"."latent_preparation" BETWEEN 0 AND 1 AND "synthetic_students"."latent_preparation" IS NOT NULL
      AND "synthetic_students"."latent_persistence" BETWEEN 0 AND 1 AND "synthetic_students"."latent_persistence" IS NOT NULL
      AND (("synthetic_students"."academic_status" = 'graduated' AND "synthetic_students"."graduation_year" >= "synthetic_students"."entry_year" AND "synthetic_students"."graduation_year" IS NOT NULL)
        OR ("synthetic_students"."academic_status" <> 'graduated' AND "synthetic_students"."graduation_year" IS NULL))
      AND ("synthetic_students"."exit_reason" IS NULL OR "synthetic_students"."exit_reason" IN ('degree_change','university_exit','interruption'))));--> statement-breakpoint
-- Cross-table invariants are deferred so a complete student trajectory is inserted atomically.
CREATE FUNCTION validate_synthetic_trajectory() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  sid uuid;
  student_row synthetic_students%ROWTYPE;
  cohort_row synthetic_cohorts%ROWTYPE;
  credits numeric;
  latest integer;
BEGIN
  IF TG_TABLE_NAME = 'synthetic_students' THEN sid := NEW.id; ELSE sid := NEW.student_id; END IF;
  SELECT * INTO student_row FROM synthetic_students WHERE id = sid;
  IF student_row.cohort_id IS NULL THEN
    IF TG_TABLE_NAME <> 'synthetic_students' THEN RAISE EXCEPTION 'Longitudinal record requires a cohort'; END IF;
    RETURN NULL;
  END IF;
  SELECT * INTO cohort_row FROM synthetic_cohorts WHERE id = student_row.cohort_id;
  IF student_row.study_plan_id <> cohort_row.study_plan_id OR student_row.entry_year <> cohort_row.entry_year THEN
    RAISE EXCEPTION 'Student and cohort identity mismatch';
  END IF;
  SELECT coalesce(sum(credits_passed + credits_recognized), 0), max(academic_year)
    INTO credits, latest FROM student_enrollments WHERE student_id = sid;
  IF credits > cohort_row.total_ects
    OR latest IS DISTINCT FROM student_row.last_enrolled_year
    OR student_row.graduation_year > cohort_row.observation_end_year
    OR (student_row.academic_status = 'graduated' AND credits < cohort_row.total_ects)
    OR (student_row.academic_status IN ('inactive','transferred') AND cohort_row.observation_end_year - coalesce(latest, student_row.entry_year - 1) < 2)
    OR (student_row.academic_status = 'active' AND cohort_row.observation_end_year - coalesce(latest, student_row.entry_year - 1) >= 2)
    OR EXISTS (SELECT 1 FROM student_enrollments WHERE student_id = sid
      AND (academic_year < student_row.entry_year OR academic_year > cohort_row.observation_end_year
        OR academic_year > student_row.graduation_year))
  THEN RAISE EXCEPTION 'Inconsistent academic trajectory'; END IF;
  IF EXISTS (
    SELECT block->>'id' FROM student_enrollments e, jsonb_array_elements(e.credit_blocks) block
    WHERE e.student_id = sid GROUP BY block->>'id' HAVING count(*) > 1
  ) THEN RAISE EXCEPTION 'Duplicate passed credit block'; END IF;
  IF EXISTS (
    SELECT 1 FROM student_enrollments e WHERE e.student_id = sid
    AND (e.credits_passed <> coalesce((SELECT sum((b->>'ects')::numeric) FROM jsonb_array_elements(e.credit_blocks) b),0))
  ) THEN RAISE EXCEPTION 'Credit blocks and credits passed mismatch'; END IF;
  IF EXISTS (
    SELECT 1 FROM student_employment e WHERE e.student_id = sid AND
      (student_row.academic_status <> 'graduated' OR student_row.graduation_year IS NULL
        OR e.observation_date <= make_date(student_row.graduation_year + 1,6,30)
        OR e.observation_date > make_date(cohort_row.observation_end_year + 1,6,30)
        OR e.months_since_graduation <> (extract(year FROM e.observation_date)::integer - student_row.graduation_year - 1) * 12
          + extract(month FROM e.observation_date)::integer - 6)
  ) THEN RAISE EXCEPTION 'Inconsistent graduate employment observation'; END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER synthetic_student_trajectory
AFTER INSERT OR UPDATE ON synthetic_students DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validate_synthetic_trajectory();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER synthetic_enrollment_trajectory
AFTER INSERT OR UPDATE ON student_enrollments DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validate_synthetic_trajectory();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER synthetic_employment_trajectory
AFTER INSERT OR UPDATE ON student_employment DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validate_synthetic_trajectory();
--> statement-breakpoint
CREATE FUNCTION validate_synthetic_cohort() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM study_plans WHERE id = NEW.study_plan_id AND degree_offering_id = NEW.offering_id) THEN
    RAISE EXCEPTION 'Plan must belong to the cohort offering';
  END IF;
  IF (SELECT count(*) FROM synthetic_students WHERE cohort_id = NEW.id) <> NEW.student_count THEN
    RAISE EXCEPTION 'Cohort size mismatch';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER synthetic_cohort_integrity
AFTER INSERT OR UPDATE ON synthetic_cohorts DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validate_synthetic_cohort();
--> statement-breakpoint
CREATE FUNCTION validate_kpi_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM id FROM simulation_runs WHERE id = NEW.simulation_run_id AND status = 'completed' FOR SHARE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM degree_kpi_snapshots WHERE simulation_run_id = NEW.simulation_run_id AND offering_id = NEW.offering_id AND source_type = 'synthetic') THEN
    RAISE EXCEPTION 'Only completed runs with calculated snapshots can be published';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER degree_kpi_publication_integrity
BEFORE INSERT OR UPDATE ON degree_kpi_publications
FOR EACH ROW EXECUTE FUNCTION validate_kpi_publication();
