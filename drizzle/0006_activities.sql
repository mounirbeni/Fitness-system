ALTER TABLE "gym" ADD COLUMN "activities" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "plan" ADD COLUMN "activity" text;--> statement-breakpoint
CREATE INDEX "plan_gym_activity_idx" ON "plan" USING btree ("gym_id","activity");--> statement-breakpoint
-- Gyms created before activities existed were set up as weight-training gyms.
UPDATE "gym" SET "activities" = '{bodybuilding}' WHERE "activities" = '{}';
