CREATE TABLE admin_sessions (
 id text PRIMARY KEY NOT NULL,
 subject text NOT NULL,
 expires_at timestamp with time zone NOT NULL
);
COMMENT ON TABLE admin_sessions IS 'Revocable administrator sessions; JWT possession alone does not authorize access';
COMMENT ON COLUMN admin_sessions.id IS 'Random session identifier bound to the signed token';
COMMENT ON COLUMN admin_sessions.subject IS 'Authenticated administrator identity';
COMMENT ON COLUMN admin_sessions.expires_at IS 'Wall-clock session expiry; expired sessions cannot authorize requests';
