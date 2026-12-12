// Shares one computation between requests that arrive together on the same server instance.
// When the CDN cache is cold, many visitors can ask for the same heavy list at once; without
// this each of them would start the full set of CoinGecko calls, and together they would hit
// the rate limit and time out. With it, the first request computes and the rest wait for it.
// A finished result is reused for ttlMs; a failed one is dropped so the next request retries.
const flights = new Map<string, { at: number; p: Promise<unknown> }>();

export function singleFlight<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = flights.get(key);
  if (hit && now - hit.at < ttlMs) return hit.p as Promise<T>;
  const p = fn();
  flights.set(key, { at: now, p });
  p.catch(() => { if (flights.get(key)?.p === p) flights.delete(key); });
  if (flights.size > 200) for (const [k, v] of flights) if (now - v.at > ttlMs) flights.delete(k);
  return p;
}
