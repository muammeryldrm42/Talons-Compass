export const dynamic = "force-dynamic";
export const maxDuration = 10;

// GET /api/logo?u=<image url>
// Token logos for the video maker. Drawing an image from another site on a canvas
// blocks reading the canvas back, so logos are passed through this route.
// Only CoinGecko and GeckoTerminal image hosts are allowed, so it is not an open proxy.
const ALLOWED = /(^|\.)(coingecko\.com|geckoterminal\.com)$/i;
const MAX_BYTES = 600_000;

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("u") || "";
  let src: URL;
  try { src = new URL(raw); } catch { return new Response("Bad url", { status: 400 }); }
  if (src.protocol !== "https:" || !ALLOWED.test(src.hostname)) return new Response("Host not allowed", { status: 400 });
  try {
    const r = await fetch(src.toString(), { signal: AbortSignal.timeout(6000), next: { revalidate: 86400 } });
    const type = r.headers.get("content-type") || "";
    if (!r.ok || !type.startsWith("image/")) return new Response("Not an image", { status: 404 });
    const buf = await r.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) return new Response("Too large", { status: 413 });
    return new Response(buf, { headers: { "content-type": type, "Cache-Control": "public, s-maxage=86400, max-age=86400" } });
  } catch {
    return new Response("Couldn't load the image", { status: 502 });
  }
}
