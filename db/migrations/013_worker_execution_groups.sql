ALTER TABLE worker_heartbeats ADD COLUMN groups text[] NOT NULL DEFAULT ARRAY[]::text[];
COMMENT ON COLUMN worker_heartbeats.groups IS 'Worker execution groups serviced by this live process';
