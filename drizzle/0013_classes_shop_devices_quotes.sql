CREATE TABLE "access_device" (
	"id" text PRIMARY KEY NOT NULL,
	"gym_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"serial" text,
	"token_hash" text,
	"last_seen_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "access_device_serial_unique" UNIQUE("serial"),
	CONSTRAINT "access_device_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "class_booking" (
	"id" text PRIMARY KEY NOT NULL,
	"gym_id" text NOT NULL,
	"class_id" text NOT NULL,
	"client_id" text NOT NULL,
	"held_on" date NOT NULL,
	"status" text DEFAULT 'booked' NOT NULL,
	"recorded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gym_class" (
	"id" text PRIMARY KEY NOT NULL,
	"gym_id" text NOT NULL,
	"name" text NOT NULL,
	"activity" text,
	"coach_id" text,
	"weekday" integer NOT NULL,
	"start_time" text NOT NULL,
	"duration_min" integer NOT NULL,
	"capacity" integer,
	"archived_at" timestamp with time zone,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gym_class_weekday" CHECK ("gym_class"."weekday" BETWEEN 1 AND 7),
	CONSTRAINT "gym_class_duration_pos" CHECK ("gym_class"."duration_min" > 0),
	CONSTRAINT "gym_class_capacity_pos" CHECK ("gym_class"."capacity" IS NULL OR "gym_class"."capacity" > 0)
);
--> statement-breakpoint
CREATE TABLE "product" (
	"id" text PRIMARY KEY NOT NULL,
	"gym_id" text NOT NULL,
	"name" text NOT NULL,
	"price" integer NOT NULL,
	"stock" integer,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_price_pos" CHECK ("product"."price" > 0),
	CONSTRAINT "product_stock_nonneg" CHECK ("product"."stock" IS NULL OR "product"."stock" >= 0)
);
--> statement-breakpoint
CREATE TABLE "product_sale" (
	"id" text PRIMARY KEY NOT NULL,
	"gym_id" text NOT NULL,
	"receipt_number" integer NOT NULL,
	"items" jsonb NOT NULL,
	"amount" integer NOT NULL,
	"method" text NOT NULL,
	"cash_session_id" text,
	"received_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" text,
	"void_reason" text,
	CONSTRAINT "product_sale_amount_pos" CHECK ("product_sale"."amount" > 0),
	CONSTRAINT "product_sale_cash_needs_session" CHECK ("product_sale"."method" <> 'cash' OR "product_sale"."cash_session_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "quote_request" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"gym_name" text NOT NULL,
	"phone" text NOT NULL,
	"size" text NOT NULL,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"handled_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "attendance" ADD COLUMN "device_id" text;--> statement-breakpoint
ALTER TABLE "access_device" ADD CONSTRAINT "access_device_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_device" ADD CONSTRAINT "access_device_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_booking" ADD CONSTRAINT "class_booking_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_booking" ADD CONSTRAINT "class_booking_class_id_gym_class_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."gym_class"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_booking" ADD CONSTRAINT "class_booking_client_id_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_booking" ADD CONSTRAINT "class_booking_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gym_class" ADD CONSTRAINT "gym_class_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gym_class" ADD CONSTRAINT "gym_class_coach_id_user_id_fk" FOREIGN KEY ("coach_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gym_class" ADD CONSTRAINT "gym_class_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_sale" ADD CONSTRAINT "product_sale_gym_id_gym_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gym"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_sale" ADD CONSTRAINT "product_sale_cash_session_id_cash_session_id_fk" FOREIGN KEY ("cash_session_id") REFERENCES "public"."cash_session"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_sale" ADD CONSTRAINT "product_sale_received_by_user_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_sale" ADD CONSTRAINT "product_sale_voided_by_user_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_device_gym_idx" ON "access_device" USING btree ("gym_id");--> statement-breakpoint
CREATE UNIQUE INDEX "class_booking_uidx" ON "class_booking" USING btree ("class_id","held_on","client_id");--> statement-breakpoint
CREATE INDEX "class_booking_gym_day_idx" ON "class_booking" USING btree ("gym_id","held_on");--> statement-breakpoint
CREATE INDEX "class_booking_client_idx" ON "class_booking" USING btree ("client_id","held_on");--> statement-breakpoint
CREATE INDEX "gym_class_gym_idx" ON "gym_class" USING btree ("gym_id","weekday","start_time");--> statement-breakpoint
CREATE INDEX "product_gym_idx" ON "product" USING btree ("gym_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "product_sale_gym_receipt_uidx" ON "product_sale" USING btree ("gym_id","receipt_number");--> statement-breakpoint
CREATE INDEX "product_sale_gym_created_idx" ON "product_sale" USING btree ("gym_id","created_at");--> statement-breakpoint
CREATE INDEX "product_sale_cash_session_idx" ON "product_sale" USING btree ("cash_session_id");--> statement-breakpoint
CREATE INDEX "quote_request_time_idx" ON "quote_request" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_device_id_access_device_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."access_device"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint

-- Integrity guards, same rules as 0001.

-- 1) Shop sales are never deleted. The only allowed update is voiding, once.
CREATE OR REPLACE FUNCTION product_sale_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'sales cannot be deleted; void them instead';
  END IF;
  IF OLD.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'sale already voided';
  END IF;
  IF NEW.id <> OLD.id OR NEW.gym_id <> OLD.gym_id OR NEW.receipt_number <> OLD.receipt_number
     OR NEW.items <> OLD.items OR NEW.amount <> OLD.amount OR NEW.method <> OLD.method
     OR NEW.cash_session_id IS DISTINCT FROM OLD.cash_session_id
     OR NEW.received_by <> OLD.received_by OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'sales are immutable; only voiding is allowed';
  END IF;
  IF NEW.voided_at IS NULL OR NEW.voided_by IS NULL OR coalesce(trim(NEW.void_reason), '') = '' THEN
    RAISE EXCEPTION 'voiding requires voided_at, voided_by and a reason';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER product_sale_guard_trg
  BEFORE UPDATE OR DELETE ON "product_sale"
  FOR EACH ROW EXECUTE FUNCTION product_sale_guard();
--> statement-breakpoint

-- 2) Cash sales go into an OPEN register of the same gym (function from 0001).
CREATE TRIGGER product_sale_cash_session_check_trg
  BEFORE INSERT ON "product_sale"
  FOR EACH ROW EXECUTE FUNCTION payment_cash_session_check();
--> statement-breakpoint

-- 3) A class registration, its member and its class belong to the same gym.
CREATE OR REPLACE FUNCTION class_booking_same_gym() RETURNS trigger AS $$
DECLARE g text;
BEGIN
  SELECT gym_id INTO g FROM client WHERE id = NEW.client_id;
  IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'client belongs to another gym'; END IF;
  SELECT gym_id INTO g FROM gym_class WHERE id = NEW.class_id;
  IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'class belongs to another gym'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER class_booking_same_gym_trg BEFORE INSERT OR UPDATE ON "class_booking"
  FOR EACH ROW EXECUTE FUNCTION class_booking_same_gym();
