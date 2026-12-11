// MCP server for Talons Compass. Exposes the Compass reads to AI agents as
// tools over JSON-RPC 2.0 (Streamable HTTP transport, stateless).
// It only calls the app's own API routes and reads data/backtest.json; it never
// holds keys, wallets or funds, and it does not change the signal engine.
import bt from "@/data/backtest.json";
import { TOOLS, LISTS } from "@/lib/mcpTools";
import { readSummary } from "@/lib/summary";
import { isStable } from "@/lib/cg";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SERVER = { name: "talons-compass", version: "1.0.0" };
const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version",
};
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const WSOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";


// ---------- helpers ----------
class ToolError extends Error {}
const MAX_BATCH = 10;

async function api(origin: string, path: string) {
  const r = await fetch(`${origin}${path}`, { headers: { accept: "application/json" }, cache: "no-store" });
  let d: any = null;
  try { d = await r.json(); } catch { /* not json */ }
  if (!r.ok) throw new ToolError(d?.missingKey ? "The server's CoinGecko API key is missing." : d?.error || `Request failed (${r.status})`);
  return d;
}

const norm = (x: string) => x.replace(/^\$/, "").trim().toLowerCase();

// Symbol, name or mint -> the token's deepest Solana pool
// A Buy or Sell read on a stablecoin means nothing: the read tools say so instead of reading it
function notStable<T extends { symbol: string; mint: string }>(t: T): T {
  if (isStable(t.symbol, t.mint)) throw new ToolError(`${t.symbol} is a stablecoin pegged to a fixed price, so Compass doesn't read it. Ask about a token that trades freely.`);
  return t;
}

async function resolveToken(origin: string, input: string) {
  const q = (input || "").trim();
  if (!q) throw new ToolError("Give a token symbol, name or mint address.");
  if (ADDR.test(q)) {
    const d = await api(origin, `/api/universe?mint=${q}`);
    const t = d.tokens?.[0];
    if (!t) throw new ToolError(`No Solana pool found for mint ${q}.`);
    return { ...t, mint: q, symbol: q === WSOL ? "SOL" : t.symbol };
  }
  if (["sol", "solana", "wsol"].includes(norm(q))) {
    const d = await api(origin, `/api/universe?mint=${WSOL}`);
    if (d.tokens?.[0]) return { ...d.tokens[0], mint: WSOL, symbol: "SOL" };
  }
  const d = await api(origin, `/api/universe?resolve=${encodeURIComponent(q)}`);
  const t = d.tokens?.[0];
  if (!t) throw new ToolError(`No Solana token matches "${q}". Try the mint address.`);
  return t;
}

const CALL = (dir: string) => (dir === "bullish" ? "Buy" : dir === "bearish" ? "Sell" : "Neutral");
const r2 = (x: number) => Math.round(x * 100) / 100;

function summarizeRead(d: any) {
  const o = d.overall;
  return {
    read: o.tfAvailable ? (o.strong ? `Strong ${CALL(o.dir).toLowerCase()}` : CALL(o.dir)) : "Not enough history",
    summary: readSummary(d.timeframes || [], o) || undefined,
    score: r2(o.score),
    strong: o.strong,
    timeframesWithData: o.tfAvailable,
    strategies: d.strategies,
    timeframes: (d.timeframes || []).map((t: any) => t.ok
      ? {
          timeframe: t.tf, read: t.long + t.short ? CALL(t.dir) : "No votes", score: r2(t.score),
          buyVotes: t.long, sellVotes: t.short,
          strongestSignals: (t.top || []).slice(0, 4).map((s: any) => ({ strategy: s.name, side: s.side === "long" ? "buy" : "sell", confidence: r2(s.confidence), reason: s.reason })),
        }
      : { timeframe: t.tf, read: "Not enough candles", candles: t.candles }),
  };
}

function tokenInfo(t: any, origin: string) {
  return {
    symbol: t.symbol, name: t.stockName || t.name, mint: t.mint, pool: t.address, dex: t.dex || undefined,
    priceUsd: t.priceUsd, change24hPct: r2(t.change24h || 0), liquidityUsd: Math.round(t.liquidity || 0), volume24hUsd: Math.round(t.volume24h || 0),
    riskFlags: t.risks || [],
    page: `${origin}/token/${t.mint || t.address}`,
  };
}

function jupiterUrl(mint: string, side: "buy" | "sell") {
  if (mint === WSOL) return side === "buy" ? `https://jup.ag/swap/USDC-SOL` : `https://jup.ag/swap/SOL-USDC`;
  return side === "buy" ? `https://jup.ag/swap/SOL-${mint}` : `https://jup.ag/swap/${mint}-SOL`;
}

async function readTokens(origin: string, tokens: any[]) {
  const out: any[] = [];
  for (let i = 0; i < tokens.length; i += 4) {
    const batch = await Promise.all(tokens.slice(i, i + 4).map(async (t) => {
      try { return { t, d: await api(origin, `/api/direction?pool=${t.address}&mint=${t.mint}`) }; }
      catch { return { t, d: null }; }
    }));
    out.push(...batch);
  }
  return out;
}

// ---------- tools ----------
async function callTool(name: string, args: any, origin: string): Promise<any> {
  switch (name) {
    case "get_token_read": {
      const t = notStable(await resolveToken(origin, args.token));
      const d = await api(origin, `/api/direction?pool=${t.address}&mint=${t.mint}`);
      return { token: tokenInfo(t, origin), ...summarizeRead(d), note: "A market read from historical price patterns, not financial advice." };
    }

    case "scan_market": {
      // An unknown list name is an error, not a silent switch to another list
      if (args.list !== undefined && !LISTS.includes(args.list)) throw new ToolError(`Unknown list "${args.list}". Use one of: ${LISTS.join(", ")}.`);
      const list = args.list ?? "trending";
      const dirWanted = ["buy", "sell"].includes(args.direction) ? args.direction : "any";
      const limit = Math.max(1, Math.min(15, Number(args.limit) || 10));
      const d = await api(origin, `/api/universe?list=${list}&limit=${limit}`);
      const reads = await readTokens(origin, d.tokens || []);
      const rows = reads
        .filter(({ d }) => d && d.overall.tfAvailable)
        .map(({ t, d }) => ({ symbol: t.symbol, name: t.stockName || t.name, mint: t.mint, ...summarizeRead(d), timeframes: undefined,
          perTimeframe: Object.fromEntries((d.timeframes || []).map((x: any) => [x.tf, x.ok && x.long + x.short ? `${CALL(x.dir)} ${r2(x.score)}` : "n/a"])),
          page: `${origin}/token/${t.mint || t.address}` }))
        .filter((r) => dirWanted === "any" || (dirWanted === "buy" ? r.score >= 0.15 : r.score <= -0.15))
        .sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
      return { list, scanned: reads.length, results: rows, note: "Sorted by conviction (absolute score). Not financial advice." };
    }

    case "read_wallet": {
      const address = String(args.address || "").trim();
      if (!ADDR.test(address)) throw new ToolError("That is not a valid Solana address.");
      const w = await api(origin, `/api/wallet?address=${address}`);
      const holdings: any[] = w.holdings || [];
      const reads = await readTokens(origin, holdings.filter((h) => h.pool).map((h) => ({ ...h, address: h.pool })));
      const byMint = new Map(reads.map(({ t, d }) => [t.mint, d]));
      let wSum = 0, wScore = 0;
      const exposure = { buy: 0, sell: 0, neutral: 0, unread: 0 };
      const rows = holdings.map((h) => {
        const d = byMint.get(h.mint);
        const ok = d && d.overall.tfAvailable;
        if (ok) {
          wSum += h.valueUsd; wScore += d.overall.score * h.valueUsd;
          exposure[d.overall.dir === "bullish" ? "buy" : d.overall.dir === "bearish" ? "sell" : "neutral"] += h.valueUsd;
        } else exposure.unread += h.valueUsd;
        return { symbol: h.symbol, name: h.name, mint: h.mint, amount: h.amount, valueUsd: r2(h.valueUsd), read: ok ? CALL(d.overall.dir) : "No read", score: ok ? r2(d.overall.score) : null };
      });
      const score = wSum ? wScore / wSum : 0;
      const total = holdings.reduce((a, h) => a + h.valueUsd, 0) || 1;
      return {
        address, totalUsd: r2(w.totalUsd || 0),
        walletRead: wSum ? (score >= 0.15 ? "Leans Buy" : score <= -0.15 ? "Leans Sell" : "Split") : "No readable holdings",
        walletScore: r2(score),
        exposurePct: Object.fromEntries(Object.entries(exposure).map(([k, v]) => [k, Math.round((v / total) * 1000) / 10])),
        holdings: rows, hidden: w.hidden,
        page: `${origin}/wallet?address=${address}`,
      };
    }

    case "get_signal_history": {
      const tf = ["15m", "1h", "4h", "1d"].includes(args.timeframe) ? args.timeframe : "4h";
      const t = notStable(await resolveToken(origin, args.token));
      const d = await api(origin, `/api/signals?pool=${t.address}&mint=${t.mint}&tf=${tf}`);
      return {
        token: { symbol: t.symbol, mint: t.mint }, timeframe: tf, candlesRead: d.bars,
        current: d.current ? { read: CALL(d.current.dir), score: d.current.score } : null,
        rule: d.rule,
        sideChanges: (d.markers || []).map((m: any) => ({ time: new Date(m.time * 1000).toISOString(), side: m.side, score: m.score })),
        page: `${origin}/token/${t.mint || t.address}`,
      };
    }

    case "search_tokens": {
      const q = String(args.query || "").trim();
      if (q.length < 2) throw new ToolError("Search needs at least 2 characters.");
      const d = await api(origin, ADDR.test(q) ? `/api/universe?mint=${q}` : `/api/universe?q=${encodeURIComponent(q)}`);
      return { results: (d.tokens || []).slice(0, 10).map((t: any) => tokenInfo(t, origin)) };
    }

    case "list_tokens": {
      // An unknown list name is an error, not a silent switch to another list
      if (args.list !== undefined && !LISTS.includes(args.list)) throw new ToolError(`Unknown list "${args.list}". Use one of: ${LISTS.join(", ")}.`);
      const list = args.list ?? "trending";
      const limit = Math.max(1, Math.min(30, Number(args.limit) || 20));
      const d = await api(origin, `/api/universe?list=${list}&limit=${limit}`);
      return { list, tokens: (d.tokens || []).map((t: any) => tokenInfo(t, origin)) };
    }

    case "get_backtest": {
      const data = bt as any;
      const view = (s: any) => s.trendR1 ?? s.trend ?? s;
      const perToken = (a: any) => (a.tokensWithTrades ? r2(a.totalReturn / a.tokensWithTrades) : null);
      const q = String(args.strategy || "").trim().toLowerCase();
      if (q) {
        const s = data.strategies.find((x: any) => x.id.toLowerCase() === q || x.name.toLowerCase() === q)
          || data.strategies.find((x: any) => x.name.toLowerCase().includes(q));
        if (!s) throw new ToolError(`No strategy matches "${args.strategy}".`);
        const a = view(s).all;
        return {
          strategy: s.name, family: s.categoryLabel, setup: "trend filter, 1R target",
          trades: a.trades, winRatePct: a.winRate, avgReturnPerTradePct: a.avgReturn, returnPerTokenPct: perToken(a), tStat: a.tStat,
          first70PctAvg: a.is.avgReturn, last30PctAvg: a.oos.avgReturn, tokensInProfit: `${a.tokensProfitable} of ${a.tokensWithTrades}`,
          robust: view(s).robust, costs: data.method.roundTripCostPct ? `${data.method.roundTripCostPct}% per trade` : "before costs",
        };
      }
      const V = data.strategies.map((s: any) => ({ s, v: view(s) }));
      const enough = V.filter(({ v }: any) => v.all.trades >= 25);
      const top = enough.filter(({ v }: any) => v.robust).sort((a: any, b: any) => (perToken(b.v.all) ?? 0) - (perToken(a.v.all) ?? 0)).slice(0, 10);
      return {
        generatedAt: data.generatedAt, source: data.source, tokens: data.tokens.map((t: any) => t.symbol), timeframes: data.method.timeframes,
        setup: "trend filter, 1R target", costs: data.method.roundTripCostPct ? `${data.method.roundTripCostPct}% per trade` : "before costs",
        strategiesTested: data.strategies.length,
        inProfit: `${enough.filter(({ v }: any) => (v.all.avgReturn ?? 0) > 0).length} of ${enough.length} (25+ trades)`,
        robust: V.filter(({ v }: any) => v.robust).length,
        topRobust: top.map(({ s, v }: any) => ({ strategy: s.name, winRatePct: v.all.winRate, returnPerTokenPct: perToken(v.all), tStat: v.all.tStat })),
        details: `${origin}/docs#backtest`,
      };
    }

    case "get_token_safety": {
      const t = await resolveToken(origin, args.token);
      const d = await api(origin, `/api/tokeninfo?mint=${t.mint}`);
      if (!d.available) return { token: tokenInfo(t, origin), safety: null, note: "CoinGecko has no safety data for this token yet." };
      const yesNo = (v: boolean | null, yes: string, no: string) => (v === null ? "not reported" : v ? yes : no);
      return {
        token: tokenInfo(t, origin),
        geckoTerminalScore: d.gtScore,
        mintAuthority: yesNo(d.mintAuthority, "active (new tokens can be minted)", "revoked"),
        freezeAuthority: yesNo(d.freezeAuthority, t.stockName ? "active (normal for tokenized stocks)" : "active (wallets can be frozen)", "revoked"),
        honeypot: yesNo(d.honeypot, "flagged", "not flagged"),
        holders: d.holders,
        top10RealWalletsPct: d.realHolders?.top10 ?? null,
        excludedFromTop10: d.realHolders ? { liquidityPoolsAndPrograms: d.realHolders.pools, exchanges: d.realHolders.exchanges, burned: d.realHolders.burned } : null,
        developerHoldingPct: d.devHoldingPct,
        links: d.links,
        note: "top10RealWalletsPct leaves out liquidity pools, program vaults, burn addresses and labelled exchange wallets. holders.top10 counts every address.",
      };
    }

    case "get_smart_money": {
      const t = await resolveToken(origin, args.token);
      const d = await api(origin, `/api/smart?mint=${t.mint}`);
      const n = Math.min(20, Math.max(1, Number(args.limit) || 10));
      const s = d.summary || {};
      return {
        token: tokenInfo(t, origin),
        summary: s.count ? `${(s.holding || 0) + (s.trimming || 0)} of the ${s.count - (s.unknown || 0)} most profitable wallets still hold ${t.symbol} (${s.holding || 0} holding, ${s.trimming || 0} trimming, ${s.exited || 0} exited).` : "CoinGecko has no trader data for this token (it covers tokens created after September 2023).",
        topWinners: (d.traders || []).slice(0, n).map((x: any) => ({
          wallet: x.address, label: x.label || x.name || null, realizedPnlUsd: x.realized, unrealizedPnlUsd: x.unrealized,
          avgBuyUsd: x.avgBuy, avgSellUsd: x.avgSell, status: x.status, keptShare: x.kept,
        })),
        page: `${origin}/smart?token=${t.mint}`,
      };
    }

    case "check_before_buy": {
      const t = String(args.token || "").trim();
      const q = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(t) ? t : `$${t.replace(/^\$/, "").toUpperCase()}`;
      const amount = Math.min(10_000_000, Math.max(1, Math.round(Number(args.usd) || 500)));
      const d = await api(origin, `/api/check?q=${encodeURIComponent(q)}&usd=${amount}`);
      if (!d.found) return { found: false, note: d.reason === "stablecoin" ? "That is a stablecoin." : `No Solana token found for ${t}.` };
      return {
        summary: `${d.symbol}: ${d.passed} of ${d.total} checks passed for a $${amount} buy (${d.verdict.replace("-", " ")}).`,
        token: { symbol: d.symbol, mint: d.mint, pool: d.pool, priceUsd: d.price, change24hPct: d.change24h },
        checks: Object.fromEntries(d.checks.map((c: any) => [c.key, { result: c.state, value: c.value, note: c.note }])),
        levels1h: d.levels, poolAgeDays: d.ageDays === null ? null : Math.round(d.ageDays * 10) / 10, listedOnCoinGecko: d.listed, latestNews: d.news,
        links: d.links,
        notChecked: "Sniper and bundle wallets are not reported by CoinGecko and are not checked. Not financial advice.",
      };
    }

    case "get_futures": {
      const d = await api(origin, `/api/futures`);
      const n = Math.min(50, Math.max(1, Number(args.limit) || 15));
      const list = (d.tokens || []).slice(0, n);
      const reads = await Promise.all(list.map((t: any) => (t.mint ? api(origin, `/api/badge?q=${t.mint}`).catch(() => null) : null)));
      const withF = (d.tokens || []).filter((t: any) => t.funding !== null);
      return {
        summary: `${withF.filter((t: any) => t.funding > 0).length} of ${withF.length} Solana tokens with futures have positive funding (longs paying shorts).`,
        tokens: list.map((t: any, i: number) => {
          const r = reads[i]?.read?.dir || null;
          const crowd = t.funding !== null && t.funding >= 0.02 && r === "bearish" ? "crowded long, chart reads Sell" : t.funding !== null && t.funding <= -0.01 && r === "bullish" ? "crowded short, chart reads Buy" : null;
          return { symbol: reads[i]?.symbol || t.symbol, mint: t.mint, openInterestUsd: t.openInterest, openInterestChange24hPct: t.oiChange24h, fundingPct: t.funding, futuresVolumeUsd: t.volume, compassRead: r, warning: crowd };
        }),
        note: "CoinGecko aggregates across exchanges; it has no liquidation data. Not financial advice.",
        page: `${origin}/futures`,
      };
    }

    case "get_flip_prices": {
      const t = notStable(await resolveToken(origin, args.token));
      const d = await api(origin, `/api/flip?pool=${t.address}&mint=${t.mint}`);
      const lv = (f: any) => (f ? { price: f.price, changePct: r2(f.pct), readBecomes: CALL(f.to) } : null);
      const row = (r: any) => (r.ok
        ? { read: CALL(r.dir), score: r2(r.score), price: r.price, ifPriceRises: lv(r.up), ifPriceFalls: lv(r.down), turnsBuyAt: lv(r.buy), turnsSellAt: lv(r.sell) }
        : { read: null, note: "not enough candles" });
      return {
        token: { symbol: t.symbol, mint: t.mint },
        overall: row(d.overall),
        timeframes: Object.fromEntries((d.timeframes || []).map((r: any) => [r.tf, row(r)])),
        searchedRangePct: d.range,
        note: "Assumes the current candle closes at that price with its volume so far. Null means no change within the searched range.",
        page: `${origin}/token/${t.mint || t.address}`,
      };
    }
    case "get_fresh_tokens": {
      const d = await api(origin, `/api/fresh`);
      const v = ["safe", "caution", "danger", "all"].includes(args.verdict) ? args.verdict : "safe";
      const n = Math.min(30, Math.max(1, Number(args.limit) || 10));
      const list = (d.tokens || []).filter((t: any) => v === "all" || t.verdict === v).slice(0, n);
      return {
        summary: `${d.count?.safe ?? 0} of ${(d.tokens || []).length} Solana tokens launched in the last 24 hours passed every safety check (${d.count?.caution ?? 0} caution, ${d.count?.danger ?? 0} failed).`,
        tokens: list.map((t: any) => ({
          symbol: t.symbol, mint: t.mint, pool: t.address, ageHours: t.ageHours === null ? null : Math.round(t.ageHours * 10) / 10,
          verdict: t.verdict, priceUsd: t.priceUsd, change24hPct: t.change24h, liquidityUsd: t.liquidity, volume24hUsd: t.volume24h,
          checks: Object.fromEntries((t.checks || []).map((c: any) => [c.key, { result: c.state, note: c.note }])),
          read: t.read ? { call: t.read.strong ? `Strong ${t.read.dir === "bullish" ? "buy" : t.read.dir === "bearish" ? "sell" : "neutral"}` : t.read.dir === "bullish" ? "Buy" : t.read.dir === "bearish" ? "Sell" : "Neutral", score: t.read.score, timeframes: t.read.tf } : null,
          page: `${origin}/token/${t.mint}`,
        })),
        note: "Passing every check is not a guarantee: a team can still sell its tokens. New tokens are high risk. Not financial advice.",
        page: `${origin}/fresh`,
      };
    }

    case "get_insights": {
      if (!args.token) {
        const d = await api(origin, `/api/insights?feed=solana`);
        return {
          insights: (d.insights || []).slice(0, 10).map((i: any) => ({ title: i.title, summary: i.description, postedAt: i.postedAt, tokens: (i.related || []).map((c: any) => c.symbol) })),
          news: (d.news || []).slice(0, 8).map((n: any) => ({ title: n.title, source: n.source, url: n.url, postedAt: n.postedAt })),
          note: "Insights are AI-written by CoinGecko and can be wrong.",
          page: `${origin}/briefing`,
        };
      }
      const t = await resolveToken(origin, args.token);
      const d = await api(origin, `/api/insights?mint=${t.mint}`);
      return {
        token: tokenInfo(t, origin),
        insights: (d.insights || []).slice(0, 8).map((i: any) => ({ title: i.title, summary: i.description, postedAt: i.postedAt })),
        news: (d.news || []).slice(0, 8).map((n: any) => ({ title: n.title, source: n.source, type: n.type, url: n.url, postedAt: n.postedAt })),
        note: d.coinId ? "Insights are AI-written by CoinGecko and can be wrong." : "This token isn't listed on CoinGecko, so there are no insights or news.",
      };
    }

    case "get_trade_link": {
      const side = args.side === "sell" ? "sell" : "buy";
      const t = await resolveToken(origin, args.token);
      return {
        token: { symbol: t.symbol, mint: t.mint }, side,
        jupiterSwap: jupiterUrl(t.mint, side),
        compassPage: `${origin}/token/${t.mint || t.address}`,
        note: "Open the link and sign with your own wallet. Compass and the agent never hold funds.",
        riskFlags: t.risks || [],
      };
    }
  }
  throw new ToolError(`Unknown tool: ${name}`);
}

// ---------- transport ----------
const json = (body: any, status = 200, extra: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...CORS, ...extra } });

async function handle(msg: any, origin: string) {
  const { id, method, params } = msg || {};
  if (method === "initialize") {
    const asked = params?.protocolVersion;
    return { jsonrpc: "2.0", id, result: {
      protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER,
      instructions: "Talons Compass turns 270+ trading strategies into Buy, Sell or Neutral reads for Solana tokens and tokenized stocks, on CoinGecko onchain data. Start with get_token_read or scan_market. Reads are market analysis, not financial advice. To trade, give the user get_trade_link; never ask for keys.",
    } };
  }
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  if (method === "tools/call") {
    try {
      const args = params?.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? params.arguments : {};
      const out = await callTool(params?.name, args, origin);
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(out, null, 2) }], structuredContent: out, isError: false } };
    } catch (e: any) {
      // Tool failures go back to the model as a result it can read
      // Our own messages go back as they are; a crash on a malformed argument gets a plain message, not internals
      const internal = e instanceof TypeError || e instanceof RangeError || e instanceof SyntaxError || e instanceof ReferenceError;
      const text = internal ? "Tool failed: check that every argument has the right type (a token is a text such as WIF or a mint address)." : String(e?.message || "Tool failed").slice(0, 300);
      return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], isError: true } };
    }
  }
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

export async function POST(req: Request) {
  let body: any;
  try { body = await req.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  const origin = new URL(req.url).origin;
  const msgs = Array.isArray(body) ? body : [body];
  // Each tool call can start many data requests, so one HTTP request carries at most 10 of them
  if (msgs.length > MAX_BATCH) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: `At most ${MAX_BATCH} requests in one batch` } }, 400);
  // Notifications and responses from the client need no answer
  const requests = msgs.filter((m) => m && m.id !== undefined && m.id !== null && typeof m.method === "string");
  if (!requests.length) return new Response(null, { status: 202, headers: CORS });
  const results = await Promise.all(requests.map((m) => handle(m, origin)));
  return json(Array.isArray(body) ? results : results[0]);
}

export async function GET(req: Request) {
  // Plain GET: a human-readable description. This server does not open SSE streams.
  if ((req.headers.get("accept") || "").includes("text/event-stream")) return new Response(null, { status: 405, headers: { ...CORS, Allow: "POST, OPTIONS" } });
  return json({
    name: SERVER.name, version: SERVER.version, protocol: "mcp", transport: "streamable-http",
    endpoint: `${new URL(req.url).origin}/api/mcp`,
    tools: TOOLS.map((t) => ({ name: t.name, description: t.description })),
  });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
