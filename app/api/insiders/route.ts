import { errorJson } from "@/lib/cg";
import { insiderList, insiderToken } from "@/lib/insiders";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const ID = /^[a-z0-9][a-z0-9-]{0,80}$/;

// GET /api/insiders               Solana tokens with insider wallets on Solana
// GET /api/insiders?id=<coin id>  One token's insider wallets and their moves over 30 days
// GET /api/insiders?mint=<mint>   The same, by mint
export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id"), mint = u.searchParams.get("mint");
  try {
    if (id !== null || mint !== null) {
      if ((id !== null && !ID.test(id)) || (mint !== null && !ADDR.test(mint))) return Response.json({ error: "Invalid id or mint" }, { status: 400 });
      return Response.json(await insiderToken({ id: id || undefined, mint: mint || undefined }), { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" } });
    }
    return Response.json(await insiderList(), { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=21600" } });
  } catch (e) {
    return errorJson(e);
  }
}
