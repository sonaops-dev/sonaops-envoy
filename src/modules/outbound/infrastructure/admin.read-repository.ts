import { browseAdmin } from "@/platform/database/admin-browse";
import type { AdminBrowse } from "@/lib/admin-browse";
import type { CanonicalEventDto } from '@/modules/admin/contracts';

export const outboundAdminReads = {
  canonicalEvents: (options?: AdminBrowse) => browseAdmin<CanonicalEventDto>(`SELECT * FROM (
    SELECT m.service_id,d.message_id,de.id,de.event_type,de.occurred_at,de.canonical_payload,d.recipient_email,'recipient' AS scope FROM delivery_events de JOIN deliveries d ON d.id=de.delivery_id JOIN messages m ON m.id=d.message_id
    UNION ALL SELECT m.service_id,s.message_id,e.id,e.event_type,e.occurred_at,e.canonical_payload,NULL AS recipient_email,'submission' AS scope FROM submission_events e JOIN submissions s ON s.id=e.submission_id JOIN messages m ON m.id=s.message_id
    ) events `, { id: 'id', time: 'occurred_at', search: ['id','event_type','recipient_email','message_id'], status: 'event_type', service: 'service_id' }, options)
};
