CREATE TABLE "device_access" (
	"device_id" text NOT NULL,
	"client_id" text NOT NULL,
	"gym_id" text NOT NULL,
	"sent" text NOT NULL,
	"applied" text,
	"command_id" integer NOT NULL,
	"pending" integer NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"return_code" integer,
	"sent_at" timestamp with time zone NOT NULL,
	CONSTRAINT "device_access_device_id_client_id_pk" PRIMARY KEY("device_id","client_id")
);
--> statement-breakpoint
ALTER TABLE "access_device" ADD COLUMN "access_sync" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "access_device" ADD COLUMN "date_format" text;--> statement-breakpoint
ALTER TABLE "access_device" ADD COLUMN "protocol" text;--> statement-breakpoint
ALTER TABLE "access_device" ADD COLUMN "command_seq" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "device_access" ADD CONSTRAINT "device_access_device_id_access_device_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."access_device"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_access" ADD CONSTRAINT "device_access_client_id_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_access" ADD CONSTRAINT "device_access_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "device_access_command_uidx" ON "device_access" USING btree ("device_id","command_id");--> statement-breakpoint
CREATE INDEX "device_access_client_idx" ON "device_access" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "device_access_gym_idx" ON "device_access" USING btree ("gym_id");--> statement-breakpoint

-- A terminal and the members it is told about belong to the same gym.
CREATE OR REPLACE FUNCTION device_access_same_gym() RETURNS trigger AS $$
DECLARE g text;
BEGIN
  SELECT gym_id INTO g FROM client WHERE id = NEW.client_id;
  IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'client belongs to another gym'; END IF;
  SELECT gym_id INTO g FROM access_device WHERE id = NEW.device_id;
  IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'device belongs to another gym'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER device_access_same_gym_trg BEFORE INSERT ON "device_access"
  FOR EACH ROW EXECUTE FUNCTION device_access_same_gym();
