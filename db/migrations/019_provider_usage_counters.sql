LOCK TABLE submission_attempts, submission_deliveries IN SHARE ROW EXCLUSIVE MODE;
ALTER TABLE submission_attempts ADD COLUMN usage_recipient_count integer;
UPDATE submission_attempts a SET usage_recipient_count=(SELECT count(*)::integer FROM submission_deliveries sd WHERE sd.submission_id=a.submission_id);
ALTER TABLE submission_attempts ALTER COLUMN usage_recipient_count SET NOT NULL;
ALTER TABLE submission_attempts ADD CONSTRAINT attempt_usage_recipient_count_check CHECK (usage_recipient_count>=0);
COMMENT ON COLUMN submission_attempts.usage_recipient_count IS 'Immutable envelope recipient count captured when the provider attempt starts; survives recipient-link cascades';

CREATE TABLE provider_usage_counters (
 provider_account_id text NOT NULL,
 period_kind text NOT NULL,
 period_start date NOT NULL,
 recipient_count bigint DEFAULT 0 NOT NULL,
 PRIMARY KEY(provider_account_id,period_kind,period_start),
 CONSTRAINT provider_usage_account_fk FOREIGN KEY(provider_account_id) REFERENCES provider_accounts(id) ON DELETE CASCADE,
 CONSTRAINT provider_usage_period_check CHECK (period_kind IN ('day','month')),
 CONSTRAINT provider_usage_count_check CHECK (recipient_count>=0)
);
COMMENT ON TABLE provider_usage_counters IS 'Transactional recipient reservations per provider and UTC day/month for active or accepted attempts';
COMMENT ON COLUMN provider_usage_counters.provider_account_id IS 'Provider account whose sending quota is reserved';
COMMENT ON COLUMN provider_usage_counters.period_kind IS 'UTC quota period, day or month';
COMMENT ON COLUMN provider_usage_counters.period_start IS 'First UTC calendar date of the quota period';
COMMENT ON COLUMN provider_usage_counters.recipient_count IS 'Reserved recipients from submitting, accepted, reconciled, unknown and reconciling attempts';

INSERT INTO provider_usage_counters(provider_account_id,period_kind,period_start,recipient_count)
SELECT a.provider_account_id,p.kind,p.starts,sum(a.usage_recipient_count)
FROM submission_attempts a
CROSS JOIN LATERAL (VALUES
 ('day', (a.started_at AT TIME ZONE 'UTC')::date),
 ('month', date_trunc('month',a.started_at AT TIME ZONE 'UTC')::date)
) p(kind,starts)
WHERE a.status IN ('submitting','accepted','reconciled','unknown','reconciling')
GROUP BY a.provider_account_id,p.kind,p.starts;

CREATE FUNCTION capture_attempt_usage() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   NEW.usage_recipient_count := (SELECT count(*)::integer FROM submission_deliveries WHERE submission_id=NEW.submission_id);
 ELSIF NEW.usage_recipient_count IS DISTINCT FROM OLD.usage_recipient_count OR NEW.submission_id IS DISTINCT FROM OLD.submission_id THEN
   RAISE EXCEPTION 'Attempt usage recipient count and submission identity are immutable';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER capture_attempt_usage BEFORE INSERT OR UPDATE ON submission_attempts FOR EACH ROW EXECUTE FUNCTION capture_attempt_usage();

CREATE FUNCTION project_provider_usage() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE old_account text; old_at timestamp; old_count bigint := 0;
 new_account text; new_at timestamp; new_count bigint := 0; delta record;
BEGIN
 IF TG_OP<>'INSERT' AND OLD.status IN ('submitting','accepted','reconciled','unknown','reconciling') THEN
   old_account:=OLD.provider_account_id; old_at:=OLD.started_at AT TIME ZONE 'UTC'; old_count:=OLD.usage_recipient_count;
 END IF;
 IF TG_OP<>'DELETE' AND NEW.status IN ('submitting','accepted','reconciled','unknown','reconciling') THEN
   new_account:=NEW.provider_account_id; new_at:=NEW.started_at AT TIME ZONE 'UTC'; new_count:=NEW.usage_recipient_count;
 END IF;
 FOR delta IN
   SELECT account,kind,starts,sum(amount)::bigint AS amount FROM (VALUES
     (old_account,'day',old_at::date,-old_count),
     (old_account,'month',date_trunc('month',old_at)::date,-old_count),
     (new_account,'day',new_at::date,new_count),
     (new_account,'month',date_trunc('month',new_at)::date,new_count)
   ) changes(account,kind,starts,amount)
   WHERE account IS NOT NULL GROUP BY account,kind,starts HAVING sum(amount)<>0 ORDER BY account,kind,starts
 LOOP
   IF delta.amount<0 THEN
     UPDATE provider_usage_counters SET recipient_count=recipient_count+delta.amount
       WHERE provider_account_id=delta.account AND period_kind=delta.kind AND period_start=delta.starts;
     IF NOT FOUND THEN RAISE EXCEPTION 'Missing provider usage reservation'; END IF;
   ELSE
     INSERT INTO provider_usage_counters(provider_account_id,period_kind,period_start,recipient_count)
       VALUES(delta.account,delta.kind,delta.starts,delta.amount)
       ON CONFLICT(provider_account_id,period_kind,period_start) DO UPDATE
       SET recipient_count=provider_usage_counters.recipient_count+EXCLUDED.recipient_count;
   END IF;
 END LOOP;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER project_provider_usage AFTER INSERT OR UPDATE OR DELETE ON submission_attempts FOR EACH ROW EXECUTE FUNCTION project_provider_usage();
