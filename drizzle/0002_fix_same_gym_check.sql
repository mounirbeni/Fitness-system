-- PL/pgSQL resolves every NEW.<field> in an IF condition, even after a false
-- AND operand, so table-specific columns must be read in nested blocks.
CREATE OR REPLACE FUNCTION same_gym_check() RETURNS trigger AS $$
DECLARE g text;
BEGIN
  SELECT gym_id INTO g FROM client WHERE id = NEW.client_id;
  IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'client belongs to another gym'; END IF;

  IF TG_TABLE_NAME = 'subscription' THEN
    IF NEW.plan_id IS NOT NULL THEN
      SELECT gym_id INTO g FROM plan WHERE id = NEW.plan_id;
      IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'plan belongs to another gym'; END IF;
    END IF;
  ELSE
    IF NEW.subscription_id IS NOT NULL THEN
      SELECT gym_id INTO g FROM subscription WHERE id = NEW.subscription_id;
      IF g IS DISTINCT FROM NEW.gym_id THEN RAISE EXCEPTION 'subscription belongs to another gym'; END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
