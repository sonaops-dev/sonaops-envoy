ALTER TABLE pending_object_deletions ADD COLUMN deletion_started_at timestamp with time zone;
ALTER TABLE pending_object_deletions ADD COLUMN lease_token text;
ALTER TABLE pending_object_deletions ADD COLUMN lease_expires_at timestamp with time zone;
ALTER TABLE pending_object_deletions ADD CONSTRAINT object_deletion_lease_pair_check CHECK ((lease_token IS NULL) = (lease_expires_at IS NULL));
COMMENT ON COLUMN pending_object_deletions.deletion_started_at IS 'First irreversible deletion claim time; non-null prevents new upload completion';
COMMENT ON COLUMN pending_object_deletions.lease_token IS 'Unique physical deletion claim token fencing late completions';
COMMENT ON COLUMN pending_object_deletions.lease_expires_at IS 'Wall-clock expiry of the physical deletion claim';

CREATE TABLE retired_object_keys (
 object_key text PRIMARY KEY NOT NULL,
 retired_at timestamp with time zone DEFAULT now() NOT NULL
);
COMMENT ON TABLE retired_object_keys IS 'Permanently retired object keys preventing late deletion requests from reaching newly uploaded bytes';
COMMENT ON COLUMN retired_object_keys.object_key IS 'Private object key that can never be reused';
COMMENT ON COLUMN retired_object_keys.retired_at IS 'Retirement time committed before the first physical deletion request';
