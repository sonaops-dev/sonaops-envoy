import { afterEach, expect, it, vi } from "vitest";
import { providerHealthRequest } from "@/integrations/providers/health-request";

afterEach(() => vi.unstubAllGlobals());
it("sets an abort deadline, forbids redirects and cancels unneeded response bodies", async () => {
  const cancel=vi.fn().mockResolvedValue(undefined),fetch=vi.fn().mockResolvedValue({ ok: false, status: 403, body: { cancel } });
  vi.stubGlobal("fetch",fetch);
  expect(await providerHealthRequest("https://provider.test/health")).toEqual({ok:false,status:403});
  expect(fetch).toHaveBeenCalledWith("https://provider.test/health",expect.objectContaining({redirect:"error",signal:expect.any(AbortSignal)}));
  expect(cancel).toHaveBeenCalledOnce();
});
