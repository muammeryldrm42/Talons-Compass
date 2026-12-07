import { errorJson } from "@/lib/cg";
import { dilutionList, dilutionToken } from "@/lib/dilution";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// GET /api/dilution              Solana-native tokens by how much supply isn't circulating
// GET /api/dilution?mint=<mint>  One token
export async function GET(req: Request) {
  const mint = new URL(req.url).searchParams.get("mint");
  try {
    if (mint !== null) {
      if (!ADDR.test(mint)) return Response.json({ error: "Invalid mint" }, { status: 400 });
      return Response.json(await dilutionToken(mint), { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" } });
    }
    return Response.json(await dilutionList(), { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" } });
  } catch (e) {
    return errorJson(e);
  }
}
