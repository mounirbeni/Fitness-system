CREATE TABLE "gym_site" (
	"gym_id" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"tagline" text,
	"about" text,
	"hours" text,
	"whatsapp" text,
	"instagram" text,
	"show_prices" boolean DEFAULT true NOT NULL,
	"cover" "bytea",
	"cover_mime" text,
	"cover_updated_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lead" (
	"id" text PRIMARY KEY NOT NULL,
	"gym_id" text NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"activity" text,
	"message" text,
	"status" text DEFAULT 'new' NOT NULL,
	"client_id" text,
	"ip_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gym_site" ADD CONSTRAINT "gym_site_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead" ADD CONSTRAINT "lead_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead" ADD CONSTRAINT "lead_client_id_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_gym_status_time_idx" ON "lead" USING btree ("gym_id","status","created_at");--> statement-breakpoint
CREATE INDEX "lead_ip_time_idx" ON "lead" USING btree ("ip_hash","created_at");