import Link from "next/link";
import type { AdminPage, AdminSearchParams } from "@/lib/admin-browse";
const labels: Record<string, string> = { inbound: "Inbound messages", rawEvents: "Provider events", canonicalEvents: "Canonical events", callbackDeliveries: "Callback deliveries", audit: "Audit log", failedWork: "Failed work", suppressions: "Suppressions" };
export function AdminBrowseControls({ pages, params }: { pages: Record<string, AdminPage>; params: AdminSearchParams }) {
  const query = new URLSearchParams(Object.entries(params).flatMap(([key, value]) => typeof value === "string" ? [[key,value]] : []));
  const href = (key: string, cursor: string | null) => { const next = new URLSearchParams(query); if(cursor) next.set(`${key}Cursor`,cursor); else next.delete(`${key}Cursor`); return `?${next.toString()}`; };
  return <section aria-label="Search history" className="page-stack">
    <form method="get" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
      <label>Search ID or text <input name="q" defaultValue={query.get("q") ?? ""} maxLength={160} /></label>
      <label>Status / event / action <input name="status" defaultValue={query.get("status") ?? ""} maxLength={80} /></label>
      <label>Service ID (mail, callbacks and suppressions) <input name="service" defaultValue={query.get("service") ?? ""} maxLength={160} /></label>
      <button type="submit">Search history</button>
    </form>
    <nav aria-label="History pages" style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
      {Object.entries(pages).map(([key, page]) => <span key={key}>{labels[key] ?? key} · {page.count} records · <Link href={href(key,null)}>Latest</Link>{page.nextCursor && <> · <Link href={href(key,page.nextCursor)}>Older</Link></>}</span>)}
    </nav>
  </section>;
}
