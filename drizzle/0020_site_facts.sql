ALTER TABLE "gym_photo" ADD COLUMN "model" text;--> statement-breakpoint
ALTER TABLE "gym_photo" ADD COLUMN "rare" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gym_site" ADD COLUMN "facts" jsonb;