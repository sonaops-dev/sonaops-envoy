CREATE TABLE outbox_event_archive (
 id text PRIMARY KEY NOT NULL,
 original jsonb NOT NULL,
 archived_at timestamp with time zone DEFAULT now() NOT NULL
);
COMMENT ON TABLE outbox_event_archive IS 'Immutable copies of completed published outbox records removed from the active recovery set';
COMMENT ON COLUMN outbox_event_archive.id IS 'Original stable outbox event identifier';
COMMENT ON COLUMN outbox_event_archive.original IS 'Complete original outbox row as JSON including payload, publication times, retry count and claim fields';
COMMENT ON COLUMN outbox_event_archive.archived_at IS 'Database time of the atomic move into the archive';
