/** One bounded request with no redirect or retained provider response body. */
export const PROVIDER_HEALTH_TIMEOUT_MS = 10_000;

export async function providerHealthRequest(url: string, options: RequestInit = {}) {
  const deadline = AbortSignal.timeout(PROVIDER_HEALTH_TIMEOUT_MS);
  const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline;
  const response = await fetch(url, { ...options, redirect: "error", signal });
  await response.body?.cancel();
  return { ok: response.ok, status: response.status };
}
