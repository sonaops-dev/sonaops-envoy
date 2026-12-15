import { pool } from "@/platform/database";
import type { Pool, PoolClient } from "pg";
import type { ObjectCleanupRepository } from "../application/service";

export function objectCleanupRepository(client: Pick<Pool | PoolClient, "query"> = pool()): ObjectCleanupRepository {
  return {
    async register(key) {
      const result = await client.query(`INSERT INTO pending_object_deletions(object_key,available_at)
        SELECT $1,now()+interval '10 minutes' WHERE NOT EXISTS(SELECT 1 FROM retired_object_keys WHERE object_key=$1)
        ON CONFLICT(object_key) DO UPDATE SET available_at=EXCLUDED.available_at
        WHERE pending_object_deletions.deletion_started_at IS NULL
          AND NOT EXISTS(SELECT 1 FROM retired_object_keys WHERE object_key=$1) RETURNING object_key`, [key]);
      if (!result.rowCount) throw new Error("Object key is retired and cannot be uploaded again");
    },
    async complete(keys) {
      const result = await client.query("DELETE FROM pending_object_deletions WHERE object_key=ANY($1::text[]) AND deletion_started_at IS NULL RETURNING object_key", [keys]);
      return result.rowCount ?? 0;
    },
    async listCandidates(limit) {
      return (await client.query<{
        object_key: string;
      }>(`WITH pending AS (
          SELECT object_key,available_at AS due FROM pending_object_deletions
          WHERE available_at<=now() AND (lease_expires_at IS NULL OR lease_expires_at<=clock_timestamp())
          ORDER BY available_at,object_key LIMIT $1
        ), retired AS (
          SELECT r.object_key,r.next_check_at AS due FROM retired_object_keys r
          WHERE r.next_check_at<=clock_timestamp() AND NOT EXISTS(
            SELECT 1 FROM pending_object_deletions p WHERE p.object_key=r.object_key)
          ORDER BY r.next_check_at,r.object_key LIMIT $1
        ) SELECT object_key FROM (SELECT * FROM pending UNION ALL SELECT * FROM retired) candidates
        ORDER BY due,object_key LIMIT $1`, [limit])).rows.map(row => row.object_key);
    },
    async claim(key) {
      await client.query(`INSERT INTO pending_object_deletions(object_key,available_at,deletion_started_at)
        SELECT object_key,now(),retired_at FROM retired_object_keys
        WHERE object_key=$1 AND next_check_at<=clock_timestamp() ON CONFLICT(object_key) DO NOTHING`, [key]);
      return Boolean((await client.query("SELECT object_key FROM pending_object_deletions WHERE object_key=$1 AND available_at<=now() AND (lease_expires_at IS NULL OR lease_expires_at<=clock_timestamp()) FOR UPDATE SKIP LOCKED", [key])).rowCount);
    },
    async isReferenced(key) {
      return (await client.query<{
        referenced: boolean;
      }>(`SELECT
        EXISTS(SELECT 1 FROM raw_provider_events WHERE raw_object_key=$1 OR verification->>'objectKey'=$1)
        OR EXISTS(SELECT 1 FROM inbound_messages WHERE raw_mime_object_key=$1)
        OR EXISTS(SELECT 1 FROM inbound_attachments WHERE object_key=$1 AND content_purged_at IS NULL)
        OR EXISTS(SELECT 1 FROM outbound_files WHERE object_key=$1 AND content_purged_at IS NULL)
        OR EXISTS(SELECT 1 FROM messages WHERE content_purged_at IS NULL AND attachment_snapshot @> jsonb_build_array(jsonb_build_object('objectKey',$1::text))) AS referenced`, [key])).rows[0].referenced;
    },
    async removeClaim(key) {
      const result = await client.query("DELETE FROM pending_object_deletions WHERE object_key=$1 AND deletion_started_at IS NULL RETURNING object_key", [key]);
      if (!result.rowCount) throw new Error("Retired object key unexpectedly has a live reference");
    },
    async startDeletion(key) {
      await client.query(`INSERT INTO retired_object_keys(object_key) VALUES($1)
        ON CONFLICT(object_key) DO UPDATE SET next_check_at=clock_timestamp()+interval '1 day'`, [key]);
      return (await client.query<{ lease_token: string }>(`UPDATE pending_object_deletions SET
        deletion_started_at=COALESCE(deletion_started_at,clock_timestamp()),lease_token=gen_random_uuid()::text,
        lease_expires_at=clock_timestamp()+interval '60 seconds' WHERE object_key=$1 RETURNING lease_token`, [key])).rows[0].lease_token;
    },
    async completeDeletion(key, token) {
      return !!(await client.query(`DELETE FROM pending_object_deletions
        WHERE object_key=$1 AND lease_token=$2 AND lease_expires_at>clock_timestamp() RETURNING object_key`, [key, token])).rowCount;
    },
    async recordFailure(key, token, message) {
      await client.query(`UPDATE pending_object_deletions SET attempt_count=attempt_count+1,last_error=$3,
        available_at=GREATEST(available_at,now()+LEAST(3600,30*power(2,LEAST(attempt_count,7)))*interval '1 second'),
        lease_token=NULL,lease_expires_at=NULL WHERE object_key=$1 AND lease_token=$2 AND lease_expires_at>clock_timestamp()`, [key, token, message]);
    },
  };
}
