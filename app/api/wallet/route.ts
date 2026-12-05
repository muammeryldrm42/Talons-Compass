import { cg, errorJson, WSOL_MINT, cleanImage } from "@/lib/cg";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"; // xStocks use Token-2022
const MIN_VALUE_USD = 1;   // skip dust and airdropped spam
const MAX_HOLDINGS = 25;
const BATCH = 30;          // addresses per CoinGecko tokens/multi call

async function rpc(method: string, params: unknown[]) {
  const r = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Solana RPC ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(`Solana RPC: ${j.error.message || "error"}`);
  return j.result;
}

export interface Holding {
  mint: string;
  symbol: string;
  name: string;
  amount: number;
  priceUsd: number;
  valueUsd: number;
  pool: string | null;
  image: string | null;
  program: "spl" | "token-2022" | "native";
}

// GET /api/wallet?address=<wallet>
export async function GET(req: Request) {
  const address = (new URL(req.url).searchParams.get("address") || "").trim();
  if (!ADDR.test(address)) return Response.json({ error: "That is not a valid Solana address" }, { status: 400 });

  try {
    // 1. Balances from Solana
    const [lamports, spl, t22] = await Promise.all([
      rpc("getBalance", [address]),
      rpc("getTokenAccountsByOwner", [address, { programId: TOKEN_PROGRAM }, { encoding: "jsonParsed" }]),
      rpc("getTokenAccountsByOwner", [address, { programId: TOKEN_2022 }, { encoding: "jsonParsed" }]),
    ]);

    const amounts = new Map<string, { amount: number; program: Holding["program"] }>();
    const add = (list: any, program: Holding["program"]) => {
      for (const acc of list?.value || []) {
        const info = acc?.account?.data?.parsed?.info;
        const mint: string | undefined = info?.mint;
        const ui = Number(info?.tokenAmount?.uiAmountString ?? info?.tokenAmount?.uiAmount ?? 0);
        if (!mint || !(ui > 0)) continue;
        const prev = amounts.get(mint);
        amounts.set(mint, { amount: (prev?.amount || 0) + ui, program });
      }
    };
    add(spl, "spl");
    add(t22, "token-2022");
    const sol = Number(lamports?.value ?? 0) / 1e9;
    if (sol > 0) {
      const prev = amounts.get(WSOL_MINT);
      amounts.set(WSOL_MINT, { amount: (prev?.amount || 0) + sol, program: "native" });
    }

    // 2. Prices, names and top pools from CoinGecko onchain
    const mints = Array.from(amounts.keys());
    const meta = new Map<string, { symbol: string; name: string; price: number; pool: string | null; image: string | null }>();
    for (let i = 0; i < mints.length; i += BATCH) {
      const chunk = mints.slice(i, i + BATCH);
      try {
        const j = await cg<any>(`/onchain/networks/solana/tokens/multi/${chunk.join(",")}?include=top_pools`, 120);
        for (const t of j?.data || []) {
          const a = t?.attributes;
          if (!a?.address) continue;
          const poolId: string | undefined = t?.relationships?.top_pools?.data?.[0]?.id;
          meta.set(a.address, {
            symbol: a.symbol || "",
            name: a.name || "",
            price: Number(a.price_usd) || 0,
            pool: poolId && poolId.startsWith("solana_") ? poolId.slice(7) : null,
            image: cleanImage(a.image_url),
          });
        }
      } catch (e) {
        if (i === 0) throw e; // first batch failing usually means a key or plan problem
      }
    }

    const holdings: Holding[] = [];
    let unpriced = 0;
    for (const [mint, { amount, program }] of Array.from(amounts.entries())) {
      const m = meta.get(mint);
      if (!m || !m.price) { unpriced++; continue; }
      const valueUsd = amount * m.price;
      if (valueUsd < MIN_VALUE_USD) continue;
      holdings.push({
        mint, amount, program, priceUsd: m.price, valueUsd, pool: m.pool, image: m.image,
        symbol: mint === WSOL_MINT ? "SOL" : m.symbol,
        name: mint === WSOL_MINT ? "Solana" : m.name,
      });
    }
    holdings.sort((a, b) => b.valueUsd - a.valueUsd);
    const top = holdings.slice(0, MAX_HOLDINGS);

    return Response.json({
      address,
      holdings: top,
      totalUsd: holdings.reduce((a, h) => a + h.valueUsd, 0),
      hidden: { belowMin: amounts.size - unpriced - holdings.length, unpriced, overLimit: Math.max(0, holdings.length - MAX_HOLDINGS) },
    });
  } catch (e) {
    return errorJson(e);
  }
}
