CREATE TABLE "degree_capital_travel_times" (
	"model_version" text NOT NULL,
	"origin_province_code" varchar(2) NOT NULL,
	"destination_province_code" varchar(2) NOT NULL,
	"mode" text NOT NULL,
	"status" text NOT NULL,
	"duration_minutes" integer,
	"straight_line_km" numeric(8, 1) NOT NULL,
	"components" jsonb NOT NULL,
	CONSTRAINT "degree_capital_travel_pk" PRIMARY KEY("model_version","origin_province_code","destination_province_code","mode"),
	CONSTRAINT "degree_travel_mode" CHECK ("degree_capital_travel_times"."mode" in ('car','train','plane')),
	CONSTRAINT "degree_travel_status" CHECK ("degree_capital_travel_times"."status" in ('same_capital','simulated_unverified','requires_sea_or_border','no_air_leg','air_connection_unmodeled')),
	CONSTRAINT "degree_travel_distance" CHECK ("degree_capital_travel_times"."straight_line_km" between 0 and 10000),
	CONSTRAINT "degree_travel_mode_status" CHECK (("degree_capital_travel_times"."status" <> 'requires_sea_or_border' or "degree_capital_travel_times"."mode" in ('car','train')) and ("degree_capital_travel_times"."status" not in ('no_air_leg','air_connection_unmodeled') or "degree_capital_travel_times"."mode" = 'plane')),
	CONSTRAINT "degree_travel_duration_state" CHECK ((
    "degree_capital_travel_times"."status" = 'same_capital' and "degree_capital_travel_times"."origin_province_code" = "degree_capital_travel_times"."destination_province_code" and "degree_capital_travel_times"."duration_minutes" is not null and "degree_capital_travel_times"."duration_minutes" = 0 and "degree_capital_travel_times"."straight_line_km" = 0
  ) or (
    "degree_capital_travel_times"."origin_province_code" <> "degree_capital_travel_times"."destination_province_code" and (
      ("degree_capital_travel_times"."status" = 'simulated_unverified' and "degree_capital_travel_times"."duration_minutes" is not null and "degree_capital_travel_times"."duration_minutes" > 0) or
      ("degree_capital_travel_times"."status" in ('requires_sea_or_border','no_air_leg','air_connection_unmodeled') and "degree_capital_travel_times"."duration_minutes" is null)
    )
  ))
);
--> statement-breakpoint
CREATE TABLE "degree_province_capitals" (
	"province_code" varchar(2) PRIMARY KEY NOT NULL,
	"province_name" text NOT NULL,
	"municipality_code" varchar(5) NOT NULL,
	"capital_name" text NOT NULL,
	"latitude" numeric(12, 8) NOT NULL,
	"longitude" numeric(12, 8) NOT NULL,
	"landmass" text NOT NULL,
	"source_url" text NOT NULL,
	"source_record_id" text NOT NULL,
	"retrieved_at" timestamp with time zone NOT NULL,
	CONSTRAINT "degree_capital_code" CHECK ("degree_province_capitals"."province_code" ~ '^(0[1-9]|[1-4][0-9]|5[0-2])$' and "degree_province_capitals"."municipality_code" ~ '^[0-9]{5}$' and left("degree_province_capitals"."municipality_code",2) = "degree_province_capitals"."province_code"),
	CONSTRAINT "degree_capital_coordinates" CHECK ("degree_province_capitals"."latitude" between 27 and 44 and "degree_province_capitals"."longitude" between -19 and 5),
	CONSTRAINT "degree_capital_landmass" CHECK ("degree_province_capitals"."landmass" in ('peninsula','mallorca','gran_canaria','tenerife','ceuta','melilla'))
);
--> statement-breakpoint
CREATE TABLE "degree_travel_models" (
	"version" text PRIMARY KEY NOT NULL,
	"data_kind" text NOT NULL,
	"reference_year" integer NOT NULL,
	"assumptions" text NOT NULL,
	"parameters" jsonb NOT NULL,
	"sources" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "degree_travel_synthetic" CHECK ("degree_travel_models"."data_kind" = 'synthetic')
);
--> statement-breakpoint
ALTER TABLE "degree_capital_travel_times" ADD CONSTRAINT "degree_travel_model_fk" FOREIGN KEY ("model_version") REFERENCES "public"."degree_travel_models"("version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "degree_capital_travel_times" ADD CONSTRAINT "degree_travel_origin_fk" FOREIGN KEY ("origin_province_code") REFERENCES "public"."degree_province_capitals"("province_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "degree_capital_travel_times" ADD CONSTRAINT "degree_travel_destination_fk" FOREIGN KEY ("destination_province_code") REFERENCES "public"."degree_province_capitals"("province_code") ON DELETE no action ON UPDATE no action;