ALTER TABLE retired_object_keys ADD COLUMN next_check_at timestamp with time zone DEFAULT (now()+interval '1 day') NOT NULL;
CREATE INDEX retired_objects_due_idx ON retired_object_keys USING btree (next_check_at,object_key);
COMMENT ON COLUMN retired_object_keys.next_check_at IS 'Next bounded physical deletion audit; repeats daily to remove uploads completing after an abandoned claim';
