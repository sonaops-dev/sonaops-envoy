import { decodeCursor, encodeCursor } from "./pagination";
export type AdminBrowse = { q: string; status: string; service: string; cursor: ReturnType<typeof decodeCursor>; limit: number };
export type AdminPage = { nextCursor: string | null; count: number };
export type AdminSearchParams = Record<string, string | string[] | undefined>;
export function adminBrowse(params: AdminSearchParams = {}, key = ""): AdminBrowse {
  const text = (name: string) => typeof params[name] === "string" ? params[name] as string : "";
  const raw = text(`${key}Cursor`), cursor = decodeCursor(raw || null);
  if (raw && !cursor) throw new Error("Invalid page cursor. Clear the cursor to restart browsing.");
  return { q: text("q").trim().slice(0, 160), status: text("status").trim().slice(0, 80), service: text("service").trim().slice(0, 160), cursor, limit: 50 };
}
export function adminPage<Row extends { id: string | number; cursor_at: string }>(rows: Row[], limit = 50) {
  const data = rows.slice(0, limit);
  return { data, page: { count: data.length, nextCursor: rows.length > limit ? encodeCursor({ id: String(data.at(-1)!.id), accepted_at: new Date(data.at(-1)!.cursor_at), cursor_at: data.at(-1)!.cursor_at }) : null } };
}
