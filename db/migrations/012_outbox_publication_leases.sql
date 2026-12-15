ALTER TABLE outbox_events ADD COLUMN lease_token text;
ALTER TABLE outbox_events ADD COLUMN lease_expires_at timestamp with time zone;
ALTER TABLE outbox_events ADD CONSTRAINT outbox_lease_pair_check CHECK ((lease_token IS NULL) = (lease_expires_at IS NULL));
CREATE INDEX outbox_aggregate_latest_idx ON outbox_events USING btree (aggregate_type,aggregate_id,event_type,created_at DESC,id DESC);
COMMENT ON COLUMN outbox_events.lease_token IS 'Unique claim token fencing publication acknowledgements across dispatcher replicas';
COMMENT ON COLUMN outbox_events.lease_expires_at IS 'Wall-clock expiry of the current publication claim; null when unclaimed';

CREATE TABLE outbox_recovery_cursors (
 name text PRIMARY KEY NOT NULL,
 aggregate_type text,
 aggregate_id text,
 updated_at timestamp with time zone DEFAULT now() NOT NULL,
 CONSTRAINT outbox_recovery_cursor_pair_check CHECK ((aggregate_type IS NULL) = (aggregate_id IS NULL))
);
COMMENT ON TABLE outbox_recovery_cursors IS 'Durable recovery scan positions shared across Worker replicas and restarts';
COMMENT ON COLUMN outbox_recovery_cursors.name IS 'Recovery scan name';
COMMENT ON COLUMN outbox_recovery_cursors.aggregate_type IS 'Last examined aggregate type; null at the start of a scan';
COMMENT ON COLUMN outbox_recovery_cursors.aggregate_id IS 'Last examined aggregate identifier; null at the start of a scan';
COMMENT ON COLUMN outbox_recovery_cursors.updated_at IS 'Last update time (timestamptz); explicitly maintained by business writes, defaults to now()';
