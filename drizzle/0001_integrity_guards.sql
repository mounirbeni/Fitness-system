-- Integrity guards enforced by the database itself (defense in depth).

-- 1) The audit log is append-only.
CREATE OR REPLACE FUNCTION audit_log_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER audit_log_no_update_delete
  BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION audit_log_append_only();
--> statement-breakpoint

-- 2) Payments are never deleted. The only allowed update is voiding, once.
CREATE OR REPLACE FUNCTION payment_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'payments cannot be deleted; void them instead';
  END IF;
  IF OLD.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'payment already voided';
  END IF;
  IF NEW.id <> OLD.id OR NEW.gym_id <> OLD.gym_id OR NEW.client_id <> OLD.client_id
     OR NEW.subscription_id IS DISTINCT FROM OLD.subscription_id
     OR NEW.receipt_number <> OLD.receipt_number OR NEW.amount <> OLD.amount
     OR NEW.method <> OLD.method OR NEW.cash_session_id IS DISTINCT FROM OLD.cash_session_id
     OR NEW.received_by <> OLD.received_by OR NEW.created_at <> OLD.created_at
     OR NEW.note IS DISTINCT FROM OLD.note THEN
    RAISE EXCEPTION 'payments are immutable; only voiding is allowed';
  END IF;
  IF NEW.voided_at IS NULL OR NEW.voided_by IS NULL OR coalesce(trim(NEW.void_reason), '') = '' THEN
    RAISE EXCEPTION 'voiding requires voided_at, voided_by and a reason';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER payment_guard_trg
  BEFORE UPDATE OR DELETE ON "payment"
  FOR EACH ROW EXECUTE FUNCTION payment_guard();
--> statement-breakpoint

-- 3) A cash payment must go into an OPEN register of the same gym.
CREATE OR REPLACE FUNCTION payment_cash_session_check() RETURNS trigger AS $$
DECLARE s record;
BEGIN
  IF NEW.cash_session_id IS NOT NULL THEN
    SELECT gym_id, closed_at INTO s FROM cash_session WHERE id = NEW.cash_session_id;
    IF s.gym_id IS DISTINCT FROM NEW.gym_id THEN
      RAISE EXCEPTION 'cash session belongs to another gym';
    END IF;
    IF s.closed_at IS NOT NULL THEN
      RAISE EXCEPTION 'cash session is closed';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER payment_cash_session_check_trg
  BEFORE INSERT ON "payment"
  FOR EACH ROW EXECUTE FUNCTION payment_cash_session_check();
--> statement-breakpoint

-- 4) Closed registers are frozen.
CREATE OR REPLACE FUNCTION cash_session_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'cash sessions cannot be deleted';
  END IF;
  IF OLD.closed_at IS NOT NULL THEN
    RAISE EXCEPTION 'cash session already closed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER cash_session_guard_trg
  BEFORE UPDATE OR DELETE ON "cash_session"
  FOR EACH ROW EXECUTE FUNCTION cash_session_guard();
--> statement-breakpoint

-- 5) Cross-tenant consistency: children must belong to the same gym as their parents.
CREATE OR REPLACE FUNCTION same_gym_check() RETURNS trigger AS $$
DECLARE g text;
BEGIN
  IF TG_TABLE_NAME IN ('subscription', 'payment', 'attendance') THEN
    SELECT gym_id INTO g FROM client WHERE id = NEW.client_id;
    IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'client belongs to another gym'; END IF;
  END IF;
  IF TG_TABLE_NAME = 'subscription' AND NEW.plan_id IS NOT NULL THEN
    SELECT gym_id INTO g FROM plan WHERE id = NEW.plan_id;
    IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'plan belongs to another gym'; END IF;
  END IF;
  IF TG_TABLE_NAME IN ('payment', 'attendance') AND NEW.subscription_id IS NOT NULL THEN
    SELECT gym_id INTO g FROM subscription WHERE id = NEW.subscription_id;
    IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'subscription belongs to another gym'; END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER subscription_same_gym BEFORE INSERT OR UPDATE ON "subscription"
  FOR EACH ROW EXECUTE FUNCTION same_gym_check();
--> statement-breakpoint
CREATE TRIGGER payment_same_gym BEFORE INSERT ON "payment"
  FOR EACH ROW EXECUTE FUNCTION same_gym_check();
--> statement-breakpoint
CREATE TRIGGER attendance_same_gym BEFORE INSERT ON "attendance"
  FOR EACH ROW EXECUTE FUNCTION same_gym_check();
