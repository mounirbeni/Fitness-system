CREATE TABLE "invoice" (
	"id" text PRIMARY KEY NOT NULL,
	"gym_id" text NOT NULL,
	"payment_id" text NOT NULL,
	"year" integer NOT NULL,
	"number" integer NOT NULL,
	"issued_on" date NOT NULL,
	"seller" jsonb NOT NULL,
	"buyer" jsonb NOT NULL,
	"label" text NOT NULL,
	"period_start" date,
	"period_end" date,
	"amount" integer NOT NULL,
	"vat_rate" integer,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_paymentId_unique" UNIQUE("payment_id"),
	CONSTRAINT "invoice_amount_pos" CHECK ("invoice"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "lead" (
	"id" text PRIMARY KEY NOT NULL,
	"gym_id" text NOT NULL,
	"client_id" text,
	"plan_id" text,
	"source" text DEFAULT 'staff' NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"status" text DEFAULT 'new' NOT NULL,
	"follow_up_on" date,
	"notes" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member_reminder" (
	"subscription_id" text NOT NULL,
	"kind" text NOT NULL,
	"gym_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_reminder_subscription_id_kind_pk" PRIMARY KEY("subscription_id","kind")
);
--> statement-breakpoint
ALTER TABLE "client" ADD COLUMN "email_opt_out" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gym" ADD COLUMN "member_booking" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "gym" ADD COLUMN "auto_reminders" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gym" ADD COLUMN "legal_name" text;--> statement-breakpoint
ALTER TABLE "gym" ADD COLUMN "ice" text;--> statement-breakpoint
ALTER TABLE "gym" ADD COLUMN "tax_id" text;--> statement-breakpoint
ALTER TABLE "gym" ADD COLUMN "trade_register" text;--> statement-breakpoint
ALTER TABLE "gym" ADD COLUMN "vat_rate" integer;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_payment_id_payment_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead" ADD CONSTRAINT "lead_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead" ADD CONSTRAINT "lead_client_id_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead" ADD CONSTRAINT "lead_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead" ADD CONSTRAINT "lead_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_reminder" ADD CONSTRAINT "member_reminder_subscription_id_subscription_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscription"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_reminder" ADD CONSTRAINT "member_reminder_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_gym_number_uidx" ON "invoice" USING btree ("gym_id","year","number");--> statement-breakpoint
CREATE INDEX "lead_gym_idx" ON "lead" USING btree ("gym_id","status","created_at");--> statement-breakpoint
CREATE INDEX "lead_client_idx" ON "lead" USING btree ("client_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lead_open_renewal_uidx" ON "lead" USING btree ("client_id") WHERE "lead"."source" = 'renewal' AND "lead"."status" IN ('new', 'contacted', 'trial');--> statement-breakpoint
CREATE INDEX "member_reminder_gym_idx" ON "member_reminder" USING btree ("gym_id","created_at");--> statement-breakpoint

-- Hand-written guards (defense in depth, like 0001 and 0013).
-- 1) Invoices are never edited or deleted, and their payment belongs to the same gym.
CREATE OR REPLACE FUNCTION invoice_guard() RETURNS trigger AS $$
DECLARE g text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'invoices are immutable';
  END IF;
  SELECT gym_id INTO g FROM payment WHERE id = NEW.payment_id;
  IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'payment belongs to another gym'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER invoice_guard_trg
  BEFORE INSERT OR UPDATE OR DELETE ON "invoice"
  FOR EACH ROW EXECUTE FUNCTION invoice_guard();
--> statement-breakpoint

-- 2) A prospect, its member and its plan belong to the same gym.
CREATE OR REPLACE FUNCTION lead_same_gym() RETURNS trigger AS $$
DECLARE g text;
BEGIN
  IF NEW.client_id IS NOT NULL THEN
    SELECT gym_id INTO g FROM client WHERE id = NEW.client_id;
    IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'client belongs to another gym'; END IF;
  END IF;
  IF NEW.plan_id IS NOT NULL THEN
    SELECT gym_id INTO g FROM plan WHERE id = NEW.plan_id;
    IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'plan belongs to another gym'; END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER lead_same_gym_trg BEFORE INSERT OR UPDATE ON "lead"
  FOR EACH ROW EXECUTE FUNCTION lead_same_gym();
