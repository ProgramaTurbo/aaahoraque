CREATE TABLE "degree_center_locations" (
	"center_id" uuid PRIMARY KEY NOT NULL,
	"latitude" numeric(10, 7) NOT NULL,
	"longitude" numeric(10, 7) NOT NULL,
	"precision" varchar(20) NOT NULL,
	"location_name" text NOT NULL,
	"address" text,
	"municipality" text,
	"source_name" text NOT NULL,
	"source_url" text NOT NULL,
	"source_record_id" text,
	"verification_method" varchar(30) NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL,
	"retrieved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "degree_center_locations_latitude" CHECK ("degree_center_locations"."latitude" between -90 and 90),
	CONSTRAINT "degree_center_locations_longitude" CHECK ("degree_center_locations"."longitude" between -180 and 180),
	CONSTRAINT "degree_center_locations_precision" CHECK ("degree_center_locations"."precision" in ('faculty', 'campus')),
	CONSTRAINT "degree_center_locations_verification" CHECK ("degree_center_locations"."verification_method" in ('official_dataset', 'manual_review')),
	CONSTRAINT "degree_center_locations_source" CHECK ("degree_center_locations"."source_url" ~ '^https?://')
);
--> statement-breakpoint
ALTER TABLE "degree_center_locations" ADD CONSTRAINT "degree_center_locations_center_id_academic_centers_id_fk" FOREIGN KEY ("center_id") REFERENCES "public"."academic_centers"("id") ON DELETE cascade ON UPDATE no action;