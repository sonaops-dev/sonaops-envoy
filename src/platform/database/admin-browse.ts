import { query } from "@/platform/database";
import { adminBrowse, type AdminBrowse } from "@/lib/admin-browse";

/** Expressions and SELECT come from repository-owned SQL. Every external value remains parameterized. */
export function browseAdmin<Row extends object>(select: string, columns: { id: string; time: string; search: string[]; status?: string; service?: string }, options: AdminBrowse = adminBrowse()) {
  const cursor = options.cursor;
  const where = ["($1::text='' OR concat_ws(' '," + columns.search.join(",") + ") ILIKE '%'||$1||'%')",
    `($4::timestamptz IS NULL OR (${columns.time},${columns.id}::text)<($4,$5::text))`];
  if (columns.status) where.push(`($2::text='' OR ${columns.status}=$2)`);
  if (columns.service) where.push(`($3::text='' OR ${columns.service}=$3)`);
  // Keep all placeholders typed even for resources without a status or service dimension.
  return query<Row & { cursor_at: string }>(`SELECT result.*,to_char(${columns.time} AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
    FROM (${select}) result WHERE ${where.join(" AND ")} AND $2::text IS NOT NULL AND $3::text IS NOT NULL
    ORDER BY ${columns.time} DESC,${columns.id}::text DESC LIMIT $6`, [options.q,options.status,options.service,cursor?.at ?? null,cursor?.id ?? null,options.limit+1]);
}
