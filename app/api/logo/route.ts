export const dynamic = "force-dynamic";
export const maxDuration = 10;

// GET /api/logo?u=<image url>
// Token logos for the video maker. Drawing an image from another site on a canvas
// blocks reading the canvas back, so logos are passed through this route.
// Only CoinGecko and GeckoTerminal image hosts on the standard https port are allowed,
// redirects are followed only to those hosts, and the size is capped, so it is not an open proxy.
const ALLOWED = /(^|\.)(coingecko\.com|geckoterminal\.com)$/i;
const MAX_BYTES = 600_000;
const MAX_HOPS = 2;

function allowed(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.port !== "" || u.username || u.password || !ALLOWED.test(u.hostname)) return null;
    return u;
  } catch { return null; }
}

export async function GET(req: Request) {
  let src = allowed(new URL(req.url).searchParams.get("u") || "");
  if (!src) return new Response("Host not allowed", { status: 400 });
  try {
    let r: Response | null = null;
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      r = await fetch(src.toString(), { redirect: "manual", signal: AbortSignal.timeout(6000), next: { revalidate: 86400 } });
      if (r.status < 300 || r.status >= 400) break;
      const next = allowed(new URL(r.headers.get("location") || "", src).toString());
      if (!next || hop === MAX_HOPS) return new Response("Redirect not allowed", { status: 400 });
      src = next;
    }
    const type = r?.headers.get("content-type") || "";
    // Raster images only: an SVG can carry script, so it is never served from this site
    if (!r || !r.ok || !/^image\/(png|jpe?g|webp|gif|avif)\b/i.test(type)) return new Response("Not an image", { status: 404 });
    if (Number(r.headers.get("content-length") || 0) > MAX_BYTES) return new Response("Too large", { status: 413 });
    // Read at most MAX_BYTES, even when the size isn't announced
    const reader = r.body?.getReader();
    if (!reader) return new Response("Not an image", { status: 404 });
    const parts: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); return new Response("Too large", { status: 413 }); }
      parts.push(value);
    }
    const buf = new Uint8Array(size);
    let at = 0;
    for (const p of parts) { buf.set(p, at); at += p.byteLength; }
    return new Response(buf, { headers: { "content-type": type, "Cache-Control": "public, s-maxage=86400, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
  } catch {
    return new Response("Couldn't load the image", { status: 502 });
  }
}
