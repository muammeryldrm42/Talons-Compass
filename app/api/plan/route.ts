import { errorJson } from "@/lib/cg";
import { planTrade } from "@/lib/plan";
import { ADDR, SYMBOL } from "@/lib/badge";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// GET /api/plan?q=<mint | pool | $SYMBOL>&bank=<dollars>&risk=<percent>&entry=<price, optional>
export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get("q") || "").trim();
  const bank = Number(u.searchParams.get("bank") || 1000);
  const risk = Number(u.searchParams.get("risk") || 2);
  const entryRaw = u.searchParams.get("entry");
  const entry = entryRaw ? Number(entryRaw) : null;
  if (!ADDR.test(q) && !SYMBOL.test(q)) return Response.json({ error: "Paste a Solana token address or a symbol like WIF" }, { status: 400 });
  if (!Number.isFinite(bank) || bank < 10 || bank > 100_000_000) return Response.json({ error: "Bankroll must be between $10 and $100,000,000" }, { status: 400 });
  if (!Number.isFinite(risk) || risk < 0.1 || risk > 50) return Response.json({ error: "Risk must be between 0.1% and 50%" }, { status: 400 });
  if (entry !== null && (!Number.isFinite(entry) || entry <= 0)) return Response.json({ error: "Entry price must be a positive number" }, { status: 400 });
  try {
    const d = await planTrade(q, { entry, bank, riskPct: risk }, u.origin);
    return Response.json(d, { headers: { "Cache-Control": `public, s-maxage=${d.found ? 60 : 600}, stale-while-revalidate=300` } });
  } catch (e) {
    return errorJson(e);
  }
}
