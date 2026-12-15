import { expect, it } from "vitest";
import { retryDelaySeconds } from "@/platform/retry";
it("bounds randomized retries and preserves the exponential retry ceiling", () => {
  expect(retryDelaySeconds(60, 300, () => 0)).toBe(30);
  expect(retryDelaySeconds(60, 300, () => 1)).toBe(60);
  expect(retryDelaySeconds(600, 300, () => 0)).toBe(150);
  expect(retryDelaySeconds(600, 300, () => 1)).toBe(300);
});
