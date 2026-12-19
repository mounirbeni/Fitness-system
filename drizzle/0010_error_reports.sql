CREATE TABLE "error_report" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source" text NOT NULL,
	"level" text DEFAULT 'error' NOT NULL,
	"fingerprint" text NOT NULL,
	"name" text NOT NULL,
	"message" text NOT NULL,
	"stack" text,
	"digest" text,
	"route" text,
	"url" text,
	"method" text,
	"status_code" integer,
	"user_id" text,
	"gym_id" text,
	"user_agent" text,
	"context" jsonb
);
--> statement-breakpoint
CREATE TABLE "error_resolution" (
	"fingerprint" text PRIMARY KEY NOT NULL,
	"resolved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_by" text,
	"note" text
);
--> statement-breakpoint
CREATE INDEX "error_report_time_idx" ON "error_report" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "error_report_fp_time_idx" ON "error_report" USING btree ("fingerprint","created_at");--> statement-breakpoint
CREATE INDEX "error_report_digest_idx" ON "error_report" USING btree ("digest");