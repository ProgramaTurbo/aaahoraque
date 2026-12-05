CREATE TABLE "degree_saved_comparisons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"fingerprint" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "degree_saved_comparisons" ADD CONSTRAINT "degree_saved_comparisons_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "degree_comparisons_user_created_idx" ON "degree_saved_comparisons" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "degree_comparisons_user_fingerprint_unique" ON "degree_saved_comparisons" USING btree ("user_id","fingerprint");