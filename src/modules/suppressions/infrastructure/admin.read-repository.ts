import { browseAdmin } from "@/platform/database/admin-browse";
import type { AdminBrowse } from "@/lib/admin-browse";
import type { SuppressionDto } from '@/modules/admin/contracts';

export const suppressionAdminReads = {
  suppressions: (options?: AdminBrowse) => browseAdmin<SuppressionDto>(`SELECT s.service_id,s.id,s.scope_type,s.list_id,s.email_normalized,s.reason,s.source,s.bounce_count,s.expires_at,s.created_at,p.name AS service
    FROM suppressions s LEFT JOIN services p ON p.id=s.service_id WHERE s.active=true `, { id: 'id', time: 'created_at', search: ['id','email_normalized','reason','service','list_id'], status: 'scope_type', service: 'service_id' }, options)
};
