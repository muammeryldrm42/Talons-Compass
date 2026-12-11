import { cg } from "@/lib/cg";
import { onchainLogo } from "@/lib/onchainLogo";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// GET /api/launches/logo?mint=<mint>
// The logo of a Solana token, for the Live launches cards. CoinGecko's logo when it has one,
// otherwise the image in the token's own onchain metadata (brand-new tokens have no CoinGecko logo yet).
// The route takes a mint, never a URL, so it can't be used to fetch anything else.
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const CG_HOST = /(^|\.)(coingecko\.com|geckoterminal\.com)$/i;
const RASTER = /^image\/(png|jpe?g|webp|gif|avif)\b/i;

const image = (body: Uint8Array, type: string) => new Response(body, {
  headers: { "content-type": type, "Cache-Control": "public, s-maxage=86400, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" },
});
const none = () => new Response("No logo", { status: 404, headers: { "Cache-Control": "public, s-maxage=120" } });

export async function GET(req: Request) {
  const mint = new URL(req.url).searchParams.get("mint") || "";
  if (!ADDR.test(mint)) return new Response("Not a Solana address", { status: 400 });
  try {
    const info = await cg<any>(`/onchain/networks/solana/tokens/${mint}/info`, 3600).catch(() => null);
    const a = info?.data?.attributes || {};
    const src = a?.image?.small || a?.image_url;
    if (typeof src === "string") {
      const u = new URL(src);
      if (u.protocol === "https:" && CG_HOST.test(u.hostname)) {
        const r = await fetch(u.toString(), { signal: AbortSignal.timeout(5000), next: { revalidate: 86400 } }).catch(() => null);
        const type = r?.headers.get("content-type") || "";
        if (r?.ok && RASTER.test(type)) {
          const buf = new Uint8Array(await r.arrayBuffer());
          if (buf.byteLength <= 600_000) return image(buf, type);
        }
      }
    }
    const own = await onchainLogo(mint);
    return own ? image(own.body, own.type) : none();
  } catch {
    return none();
  }
}
