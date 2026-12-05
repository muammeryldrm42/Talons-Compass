import { cg, CgError, errorJson } from "@/lib/cg";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// "no" means revoked; an address or "yes" means someone still holds it
function authority(v: unknown): boolean | null {
  if (v === null || v === undefined || v === "unknown") return null;
  if (v === false || v === "no" || v === "") return false;
  return true;
}
function honeypot(v: unknown): boolean | null {
  if (v === true || v === "yes") return true;
  if (v === false || v === "no") return false;
  return null;
}
const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};
const https = (u: unknown): string | null => (typeof u === "string" && /^https:\/\//.test(u) ? u : null);
const handle = (h: unknown) => (typeof h === "string" && /^[A-Za-z0-9_]{1,40}$/.test(h.replace(/^@/, "")) ? h.replace(/^@/, "") : null);

// GET /api/tokeninfo?mint=<token mint>
// Safety and profile data from CoinGecko onchain token info.
export async function GET(req: Request) {
  const mint = (new URL(req.url).searchParams.get("mint") || "").trim();
  if (!ADDR.test(mint)) return Response.json({ error: "Invalid mint" }, { status: 400 });
  try {
    const j = await cg<any>(`/onchain/networks/solana/tokens/${mint}/info`, 1800);
    const a = j?.data?.attributes || {};
    const dist = a?.holders?.distribution_percentage || {};
    const gt = a?.gt_score_details || {};
    const desc = typeof a.description === "string" ? a.description.replace(/\s+/g, " ").trim() : "";
    const links: { label: string; url: string }[] = [];
    for (const w of (Array.isArray(a.websites) ? a.websites : []).slice(0, 2)) { const u = https(w); if (u) links.push({ label: "Website", url: u }); }
    const tw = handle(a.twitter_handle); if (tw) links.push({ label: "X", url: `https://x.com/${tw}` });
    const tg = handle(a.telegram_handle); if (tg) links.push({ label: "Telegram", url: `https://t.me/${tg}` });
    const dc = https(a.discord_url); if (dc) links.push({ label: "Discord", url: dc });
    return Response.json({
      available: true,
      gtScore: num(a.gt_score),
      gtDetails: { pool: num(gt.pool), transaction: num(gt.transaction), creation: num(gt.creation), info: num(gt.info), holders: num(gt.holders) },
      verified: a.gt_verified === true,
      mintAuthority: authority(a.mint_authority),
      freezeAuthority: authority(a.freeze_authority),
      honeypot: honeypot(a.is_honeypot),
      holders: {
        count: num(a?.holders?.count),
        top10: num(dist.top_10),
        next10: num(dist["11_20"] ?? dist["11_30"]),
        next20: num(dist["21_40"] ?? dist["31_50"]),
        rest: num(dist.rest),
        updated: typeof a?.holders?.last_updated === "string" ? a.holders.last_updated : null,
      },
      devHoldingPct: num(a.developer_holding_percentage),
      description: desc.length > 320 ? desc.slice(0, desc.lastIndexOf(" ", 317)).replace(/[\s.,;:]+$/, "") + "..." : desc,
      links,
    }, { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400" } });
  } catch (e) {
    if (e instanceof CgError && e.status === 404) return Response.json({ available: false });
    return errorJson(e);
  }
}
