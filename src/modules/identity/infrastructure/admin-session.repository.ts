import { query } from "@/platform/database";

export const adminSessions = {
  async create(id: string, subject: string, expiresAt: Date) {
    await query("INSERT INTO admin_sessions(id,subject,expires_at) VALUES($1,$2,$3)", [id, subject, expiresAt]);
  },
  async exists(id: string, subject: string) {
    return Boolean((await query("SELECT id FROM admin_sessions WHERE id=$1 AND subject=$2 AND expires_at>clock_timestamp()", [id, subject])).rowCount);
  },
  async revoke(id: string) {
    await query("DELETE FROM admin_sessions WHERE id=$1", [id]);
  },
};
