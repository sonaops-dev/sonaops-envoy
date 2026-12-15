-- Complete the erasure promised by existing tombstones without restoring deleted content.
-- Original message IDs, delivery facts, idempotency receipts and purge times are retained.
LOCK TABLE messages, inbound_messages, outbound_files, inbound_attachments, callback_deliveries IN SHARE ROW EXCLUSIVE MODE;

-- Tombstones can predate durable deletion intents. Capture keys before clearing references.
INSERT INTO pending_object_deletions(object_key,available_at)
SELECT object_key,clock_timestamp() FROM (
  SELECT raw_mime_object_key AS object_key FROM inbound_messages WHERE content_purged_at IS NOT NULL
  UNION SELECT object_key FROM outbound_files WHERE content_purged_at IS NOT NULL
  UNION SELECT object_key FROM inbound_attachments WHERE content_purged_at IS NOT NULL
  UNION SELECT raw_object_key FROM raw_provider_events WHERE content_purged_at IS NOT NULL
  UNION SELECT verification->>'objectKey' FROM raw_provider_events WHERE content_purged_at IS NOT NULL
) erased_objects WHERE object_key IS NOT NULL
ON CONFLICT(object_key) DO UPDATE SET available_at=EXCLUDED.available_at;

UPDATE raw_provider_events SET raw_body=NULL,raw_object_key=NULL,verification='{}',headers='{}',normalized_events=NULL
WHERE content_purged_at IS NOT NULL;

WITH candidates AS (
  SELECT DISTINCT f.id,f.object_key FROM messages m
  CROSS JOIN LATERAL jsonb_array_elements(m.attachment_snapshot) attachment
  JOIN outbound_files f ON f.id=attachment->>'fileId'
  WHERE m.content_purged_at IS NOT NULL AND f.content_purged_at IS NULL
    AND NOT EXISTS(SELECT 1 FROM messages retained WHERE retained.content_purged_at IS NULL
      AND retained.attachment_snapshot @> jsonb_build_array(jsonb_build_object('fileId',f.id)))
), removed AS (
  UPDATE outbound_files f SET file_name='',content_purged_at=clock_timestamp()
  FROM candidates c WHERE f.id=c.id RETURNING f.object_key
)
INSERT INTO pending_object_deletions(object_key,available_at)
SELECT object_key,clock_timestamp() FROM removed
ON CONFLICT(object_key) DO UPDATE SET available_at=EXCLUDED.available_at;

UPDATE callback_deliveries c SET payload='{}',last_error=NULL,
  payload_purged_at=COALESCE(payload_purged_at,clock_timestamp()),
  status=CASE WHEN status='delivered' THEN status ELSE 'terminated' END,
  terminated_at=CASE WHEN status='delivered' THEN terminated_at ELSE COALESCE(terminated_at,clock_timestamp()) END
WHERE EXISTS(SELECT 1 FROM inbound_messages i WHERE i.id=c.inbound_message_id AND i.content_purged_at IS NOT NULL)
  OR EXISTS(SELECT 1 FROM delivery_events e JOIN deliveries d ON d.id=e.delivery_id JOIN messages m ON m.id=d.message_id
    WHERE e.id=c.delivery_event_id AND m.content_purged_at IS NOT NULL)
  OR EXISTS(SELECT 1 FROM submission_events e JOIN submissions s ON s.id=e.submission_id JOIN messages m ON m.id=s.message_id
    WHERE e.id=c.submission_event_id AND m.content_purged_at IS NOT NULL);

UPDATE messages SET sensitive_content=NULL,
  sensitive_content_purged_at=COALESCE(sensitive_content_purged_at,content_purged_at),
  subject='',html_body=NULL,text_body='',headers='{}',metadata='{}',provider_tags='{}',attachment_snapshot='[]'
WHERE content_purged_at IS NOT NULL;
UPDATE inbound_messages SET subject='',sanitized_html=NULL,text_body=NULL,raw_mime_object_key=NULL
WHERE content_purged_at IS NOT NULL;
UPDATE inbound_attachments SET file_name='',content_id=NULL WHERE content_purged_at IS NOT NULL;
UPDATE outbound_files SET file_name='' WHERE content_purged_at IS NOT NULL;
UPDATE callback_deliveries SET last_error=NULL WHERE payload_purged_at IS NOT NULL;
