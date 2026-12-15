import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({ cookies: async () => ({
  get: (name: string) => jar.has(name) ? { value: jar.get(name) } : undefined,
  set: (name: string, value: string) => jar.set(name, value),
  delete: (name: string) => jar.delete(name),
}) }));
import { createAdminSession, deleteAdminSession, getAdminSession } from "@/server/admin-auth";
import { query } from "@/platform/database";

beforeEach(() => {
  jar.clear();
  vi.stubEnv("ENVOY_ADMIN_EMAIL", "operator@example.test");
  vi.stubEnv("ENVOY_ADMIN_PASSWORD", "a-test-secret");
  vi.stubEnv("ENVOY_SESSION_SECRET", "session-secret-for-revocation-test");
});
afterEach(async () => {
  await query("DELETE FROM admin_sessions WHERE subject='operator@example.test'");
  jar.clear();
  vi.unstubAllEnvs();
});
describe("administrator session revocation", () => {
  it("revokes a captured token on logout", async () => {
    await createAdminSession("operator@example.test", new Request("https://envoy.test"));
    const token = jar.get("envoy_admin_session")!;
    expect(await getAdminSession()).toEqual({ email: "operator@example.test" });
    await deleteAdminSession();
    jar.set("envoy_admin_session", token);
    expect(await getAdminSession()).toBeNull();
  });
  it("invalidates existing sessions when administrator credentials change", async () => {
    await createAdminSession("operator@example.test", new Request("https://envoy.test"));
    vi.stubEnv("ENVOY_ADMIN_PASSWORD", "replaced-password");
    expect(await getAdminSession()).toBeNull();
  });
  it("rejects expired or deleted server sessions even while JWT is valid", async () => {
    await createAdminSession("operator@example.test", new Request("https://envoy.test"));
    await query("UPDATE admin_sessions SET expires_at=clock_timestamp()-interval '1 second' WHERE subject='operator@example.test'");
    expect(await getAdminSession()).toBeNull();
  });
});
