ALTER TABLE "gym" ADD COLUMN "card_qr" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "gym_site" ADD COLUMN "logo" "bytea";--> statement-breakpoint
ALTER TABLE "gym_site" ADD COLUMN "logo_mime" text;--> statement-breakpoint
ALTER TABLE "gym_site" ADD COLUMN "logo_updated_at" timestamp with time zone;