// One /api/tokeninfo request per token in the browser: the safety panel and the token header
// both use it, so they share the same answer instead of asking twice
const cache = new Map<string, Promise<{ ok: boolean; data: any }>>();

export function loadTokenInfo(mint: string): Promise<{ ok: boolean; data: any }> {
  const hit = cache.get(mint);
  if (hit) return hit;
  const p = fetch(`/api/tokeninfo?mint=${mint}`)
    .then(async (r) => ({ ok: r.ok, data: await r.json() }))
    .then((x) => { if (!x.ok) cache.delete(mint); return x; })
    .catch((e) => { cache.delete(mint); throw e; });
  cache.set(mint, p);
  return p;
}
