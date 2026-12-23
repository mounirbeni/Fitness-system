CREATE TABLE "gym_photo" (
	"id" text PRIMARY KEY NOT NULL,
	"gym_id" text NOT NULL,
	"zone" text NOT NULL,
	"label" text,
	"data" "bytea" NOT NULL,
	"mime" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gym_site" ADD COLUMN "separate_halls" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gym_photo" ADD CONSTRAINT "gym_photo_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gym_photo_gym_idx" ON "gym_photo" USING btree ("gym_id","created_at");