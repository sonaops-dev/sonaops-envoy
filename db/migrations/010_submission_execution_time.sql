ALTER TABLE submissions ADD COLUMN next_attempt_at timestamp with time zone NOT NULL DEFAULT now();

-- Preserve the latest committed scheduling intention, excluding stale queued publications.
UPDATE submissions s SET next_attempt_at=scheduled.at
FROM (
  SELECT DISTINCT ON(aggregate_id) aggregate_id,available_at AS at FROM outbox_events
  WHERE aggregate_type='submission' AND event_type='submission.requested' AND status='pending'
  ORDER BY aggregate_id,created_at DESC,id DESC
) scheduled WHERE s.id=scheduled.aggregate_id AND s.status IN ('queued','deferred');

COMMENT ON COLUMN submissions.next_attempt_at IS 'Earliest wall-clock time at which queued or deferred submission may start another attempt';
