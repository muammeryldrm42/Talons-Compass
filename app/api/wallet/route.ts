import { cg, errorJson, WSOL_MINT, cleanImage } from "@/lib/cg";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"; // xStocks use Token-2022
const MIN_VALUE_USD = 1;   // skip dust and airdropped spam
const MAX_HOLDINGS = 25;
const BATCH = 30;          // addresses per CoinGecko tokens/multi call

// Exchange and program wallets can hold millions of token accounts: the answer runs to
// hundreds of megabytes and never fits in one request. Stop early and say so.
const RPC_TIMEOUT_MS = 12_000;
const RPC_MAX_BYTES = 30 * 1024 * 1024;
const PRICE_DEADLINE_MS = 30_000;  // from the start of the request: the RPC read and pricing together stay well inside the 60s limit
const PRICE_PARALLEL = 4;
class WalletTooBig extends Error {}

async function rpc(method: string, params: unknown[]) {
  let r: Response;
  try {
    r = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      cache: "no-store",
      signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
    });
  } catch (e: any) {
    if (e?.name === "TimeoutError" || e?.name === "AbortError") throw new WalletTooBig("timeout");
    throw e;
  }
  if (!r.ok) throw new Error(`Solana RPC ${r.status}`);
  // Read with a size cap instead of r.json(), which would hold the whole answer in memory
  const reader = r.body?.getReader();
  if (!reader) throw new Error("Solana RPC sent no answer");
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > RPC_MAX_BYTES) { await reader.cancel().catch(() => {}); throw new WalletTooBig("size"); }
      parts.push(value);
    }
  } catch (e: any) {
    if (e instanceof WalletTooBig || e?.name === "TimeoutError" || e?.name === "AbortError") throw new WalletTooBig("read");
    throw e;
  }
  const buf = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { buf.set(p, at); at += p.byteLength; }
  const j = JSON.parse(new TextDecoder().decode(buf));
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
  const requestStart = Date.now();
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
    const chunks: string[][] = [];
    for (let i = 0; i < mints.length; i += BATCH) chunks.push(mints.slice(i, i + BATCH));
    let notPriced = 0; // mints left unchecked when time ran out
    const priceChunk = async (chunk: string[], first: boolean) => {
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
        if (first) throw e; // first batch failing usually means a key or plan problem
      }
    };
    for (let i = 0; i < chunks.length; i += PRICE_PARALLEL) {
      if (Date.now() - requestStart > PRICE_DEADLINE_MS) {
        for (const c of chunks.slice(i)) notPriced += c.length;
        break;
      }
      await Promise.all(chunks.slice(i, i + PRICE_PARALLEL).map((c, k) => priceChunk(c, i + k === 0)));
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
      hidden: { belowMin: amounts.size - unpriced - holdings.length, unpriced: unpriced - notPriced, overLimit: Math.max(0, holdings.length - MAX_HOLDINGS), notPriced },
    });
  } catch (e) {
    if (e instanceof WalletTooBig) {
      return Response.json(
        { error: "This wallet holds too many token accounts to read here. Exchange and program wallets often do; try a personal wallet." },
        { status: 422 }
      );
    }
    return errorJson(e);
  }
}
