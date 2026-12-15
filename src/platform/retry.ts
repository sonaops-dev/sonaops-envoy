/** Equal jitter keeps exponential backoff bounded while avoiding synchronized retries. */
export function retryDelaySeconds(base: number, maximum: number, random: () => number = Math.random): number {
  const capped = Math.max(1, Math.min(maximum, base));
  return Math.max(1, Math.floor(capped / 2 + capped / 2 * Math.max(0, Math.min(1, random()))));
}
