ALTER TABLE raw_provider_events ADD COLUMN claim_generation bigint NOT NULL DEFAULT 0;
ALTER TABLE callback_deliveries ADD COLUMN claim_generation bigint NOT NULL DEFAULT 0;
UPDATE raw_provider_events SET claim_generation=processing_attempt_count;
UPDATE callback_deliveries SET claim_generation=attempt_count;
COMMENT ON COLUMN raw_provider_events.claim_generation IS 'Monotonic work claim generation; never reset when retry budgets restart';
COMMENT ON COLUMN callback_deliveries.claim_generation IS 'Monotonic work claim generation; never reset when retry budgets restart';
