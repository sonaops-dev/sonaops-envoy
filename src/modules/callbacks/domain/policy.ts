import { retryDelaySeconds } from "@/platform/retry";
export class CallbackUrlPolicyError extends Error {
}

export function callbackFailure(attempt: number, terminal: boolean) {
  return { dead: terminal || attempt >= 10, delaySeconds: retryDelaySeconds(60 * 2 ** (attempt - 1), 3600) };
}
