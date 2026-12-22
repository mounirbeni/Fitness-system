CREATE INDEX "payment_client_idx" ON "payment" USING btree ("client_id","created_at");--> statement-breakpoint
CREATE INDEX "subscription_plan_idx" ON "subscription" USING btree ("plan_id");