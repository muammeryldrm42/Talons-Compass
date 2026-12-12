import type { Metadata } from "next";
import bt from "@/data/backtest.json";
import { BacktestTable, BtStrategy } from "@/components/BacktestTable";
import { AgentConnect } from "@/components/AgentConnect";
import { TOOLS } from "@/lib/mcpTools";

export const metadata: Metadata = {
  title: "Docs | Talons Compass",
  description: "How Talons Compass reads Solana tokens, where the data comes from, and a full backtest of every strategy.",
};

type ReadBucket = { n: number; hitRate: number | null; avgForward: number | null };
type Series = { tf: string; candles: number; from: number; to: number; bars: number; hold: number };
type ReadTf = { buy: ReadBucket; sell: ReadBucket; neutral: ReadBucket; baseline: { n: number; upRate: number | null; avgForward: number | null } };

const data = bt as unknown as {
  generatedAt: string; source: string;
  method: {
    warmupBars: number; maxHoldBars: number; horizonBars: number; roundTripCostPct: number; switchCostPct: number;
    minHoldBars: number; inSampleShare: number; timeframes: string[];
    robust: { minTrades: number; minOosTrades: number; minT: number; minTokenShare: number };
    windowYears?: number | null; trendFilter?: string;
  };
  tokens: { symbol: string; mint: string; pool: string; group: string; liquidity: number; series: Series[] }[];
  skipped: { symbol: string; reason: string }[];
  read: Record<string, ReadTf>;
  strategies: BtStrategy[];
};

const day = (ts: number) => new Date(ts * 1000).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const pct = (v: number | null, d = 1) => (v === null ? "-" : `${v.toFixed(d)}%`);
const signed = (v: number | null) => (v === null ? "-" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`);
const tfHours: Record<string, number> = { "1h": 1, "4h": 4, "1d": 24 };
const horizonText = (tf: string) => {
  const h = (tfHours[tf] || 1) * data.method.horizonBars;
  return h % 24 === 0 ? `${h / 24} day${h === 24 ? "" : "s"}` : `${h} hours`;
};

// Only trend-filtered results are published. Default view: trend filter with the 1R target.
type Var = { all: BtStrategy["all"]; byTf: BtStrategy["byTf"]; robust: boolean };
const trendOf = (s: BtStrategy): Var => s.trend ?? s;
const viewOf = (s: BtStrategy): Var => {
  const t = trendOf(s);
  return s.trendR1 ? { ...s.trendR1, all: { ...s.trendR1.all, position: t.all.position } } : t;
};

function categorySummary() {
  const m = new Map<string, { label: string; strategies: number; trades: number; wins: number; total: number; series: number }>();
  for (const s of data.strategies) {
    const e = m.get(s.category) || { label: s.categoryLabel, strategies: 0, trades: 0, wins: 0, total: 0, series: 0 };
    e.strategies++;
    const a = viewOf(s).all;
    e.trades += a.trades;
    e.wins += a.winRate !== null ? (a.winRate / 100) * a.trades : 0;
    e.total += a.totalReturn;
    e.series += a.tokensWithTrades;
    m.set(s.category, e);
  }
  return Array.from(m.values())
    .map((e) => ({ ...e, winRate: e.trades ? (e.wins / e.trades) * 100 : null, avg: e.trades ? e.total / e.trades : null, perToken: e.series ? e.total / e.series : null }))
    .sort((a, b) => (b.avg ?? -99) - (a.avg ?? -99));
}

const SECTIONS = [
  ["what", "About Talons Compass"],
  ["inside", "What's inside"],
  ["principles", "Principles"],
  ["read", "How a read is made"],
  ["token", "Token pages and trading"],
  ["wallet", "Wallet read"],
  ["tools", "How each tool works"],
  ["data", "Data and endpoints"],
  ["agents", "For AI agents (MCP)"],
  ["built", "Built during the hackathon"],
  ["backtest", "Backtest"],
  ["coverage", "Tokens and data"],
  ["trend", "Trend filter and exits"],
  ["robust", "Robust strategies"],
  ["oos", "Did results hold up?"],
  ["accuracy", "How often the read was right"],
  ["families", "Results by strategy family"],
  ["strategies", "Every strategy"],
  ["limits", "Limits of this backtest"],
  ["rerun", "Run the backtest yourself"],
] as const;

const ENDPOINTS: [string, string][] = [
  ["/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}", "Candles for every read, every chart, the signal arrows and the backtest"],
  ["/onchain/networks/solana/trending_pools", "Trending list"],
  ["/onchain/networks/solana/tokens/{mint}/pools", "A token's deepest pool, its age and logo"],
  ["/onchain/networks/solana/pools/{pool}", "Reading a pool address from a DexScreener or GeckoTerminal link"],
  ["/onchain/networks/solana/pools?sort=h24_volume_usd_desc", "DEX share: the 200 busiest pools"],
  ["/onchain/search/pools", "Token search"],
  ["wss://stream.coingecko.com/v1 (OnchainNewToken)", "Live launches: new tokens and graduations as they happen"],
  ["/onchain/networks/solana/pools/{pool}/liquidity_events", "Live launches: liquidity pulled out of a new pool"],
  ["/onchain/networks/solana/new_pools", "Live launches: fallback when the stream can't be reached"],
  ["/onchain/pools/megafilter", "Screener, Fresh and safe, Launchpads (each launchpad is its own DEX id) and Stock memes (pools paired with a tokenized stock)"],
  ["/onchain/networks/solana/tokens/{mint}/info", "Safety: GeckoTerminal score, mint and freeze authority, honeypot flag, holders, links"],
  ["/onchain/networks/solana/tokens/{mint}/top_holders", "The 10 largest real wallets"],
  ["/onchain/networks/solana/tokens/multi/{mints}", "Wallet holdings, and launchpad survival with each token's top pools"],
  ["/onchain/networks/solana/tokens/{mint}/top_traders", "Smart money"],
  ["/onchain/wallets/{address}/pnl, /balances, /networks/solana/wallets/{address}/trades", "Smart money wallet view"],
  ["/onchain/categories, /onchain/categories/{id}/pools", "Narratives"],
  ["/coins/markets", "Top volume, Sectors, Stocks, Distance from high, New on CoinGecko prices, stablecoin peg check"],
  ["/onchain/networks/solana/tokens/{mint}/holders_chart", "Holder growth: holder count over 7 days"],
  ["/coins/{id}/supply_breakdown", "Insider wallets: the wallets holding non-circulating supply"],
  ["/onchain/networks/solana/wallets/{address}/transfers", "Insider wallets: what those wallets did with the token in 30 days"],
  ["/derivatives/underlyings", "Futures: open interest, its change, funding and volume per Solana token"],
  ["/coins/top_gainers_losers", "Gainers and Losers"],
  ["/coins/list?include_platform=true", "Mapping coins to Solana mints and their home chain"],
  ["/coins/list/new, /coins/{id}", "New on CoinGecko"],
  ["/search", "Matching a cashtag to the right Solana-native coin"],
  ["/search/trending", "Most searched: the coins people search most on CoinGecko"],
  ["/insights, /news", "Solana AI briefing, token news, and news markers on the chart"],
  ["/companies/public_treasury/solana, /entities/list, /public_treasury/{id}", "SOL treasuries: holdings, cost, mNAV"],
  ["/public_treasury/{id}/transaction_history, /holding_chart", "Every SOL purchase, and SOL held over time"],
  ["/coins/solana/market_chart", "SOL price lines"],
];

export default function DocsPage() {
  const tfs = data.method.timeframes;
  const m = data.method;
  const allSeries = data.tokens.flatMap((t) => t.series);
  const from = allSeries.length ? Math.min(...allSeries.map((s) => s.from)) : 0;
  const to = allSeries.length ? Math.max(...allSeries.map((s) => s.to)) : 0;
  const totalTrades = data.strategies.reduce((a, s) => a + viewOf(s).all.trades, 0);
  const tested = data.strategies.length;
  const cats = categorySummary();
  const enough = data.strategies.filter((s) => viewOf(s).all.trades >= 25);
  const profitable = enough.filter((s) => (viewOf(s).all.avgReturn ?? 0) > 0);
  const robust = [
    ...data.strategies.filter((s) => trendOf(s).robust).map((s) => ({ key: `${s.id}-own`, name: s.name, categoryLabel: s.categoryLabel, variant: "Strategy target", all: trendOf(s).all })),
    ...data.strategies.filter((s) => s.trendR1?.robust).map((s) => ({ key: `${s.id}-r1`, name: s.name, categoryLabel: s.categoryLabel, variant: "1R target", all: s.trendR1!.all })),
  ].sort((a, b) => (b.all.avgReturn ?? 0) - (a.all.avgReturn ?? 0));
  const significant = enough.filter((s) => (viewOf(s).all.tStat ?? 0) >= m.robust.minT);
  // Overfitting check: of the strategies that made money on the first 70%, how many still did on the last 30%?
  const V = data.strategies.map((s) => viewOf(s).all);
  const isWinners = V.filter((a) => a.is.trades >= 30 && (a.is.avgReturn ?? 0) > 0 && a.oos.trades >= 10);
  const heldUp = isWinners.filter((a) => (a.oos.avgReturn ?? 0) > 0);
  const isLosers = V.filter((a) => a.is.trades >= 30 && (a.is.avgReturn ?? 0) <= 0 && a.oos.trades >= 10);
  const turned = isLosers.filter((a) => (a.oos.avgReturn ?? 0) > 0);
  // Only the fields the table needs go to the browser
  const compact = (b: BtStrategy["all"]) => ({
    trades: b.trades, winRate: b.winRate, avgReturn: b.avgReturn, totalReturn: b.totalReturn, profitFactor: b.profitFactor, tStat: b.tStat,
    avgBarsHeld: null, exits: { tp: 0, sl: 0, timeout: 0 },
    is: { trades: b.is.trades, avgReturn: b.is.avgReturn } as BtStrategy["all"]["is"],
    oos: { trades: b.oos.trades, avgReturn: b.oos.avgReturn } as BtStrategy["all"]["oos"],
    tokensWithTrades: b.tokensWithTrades, tokensProfitable: b.tokensProfitable, position: b.position,
  });
  const compactVar = (v: { all: BtStrategy["all"]; byTf: BtStrategy["byTf"]; robust: boolean }) => ({
    robust: v.robust, all: compact(v.all), byTf: Object.fromEntries(Object.entries(v.byTf).map(([k, b]) => [k, compact(b)])),
  });
  const tableData: BtStrategy[] = data.strategies.map((s) => ({
    id: s.id, name: s.name, category: s.category, categoryLabel: s.categoryLabel,
    ...compactVar(trendOf(s)),
    r1: s.trendR1 ? compactVar({ ...s.trendR1, all: { ...s.trendR1.all, position: trendOf(s).all.position } }) : undefined,
  }));
  // Trend filter comparison
  const cmp = (pick: (s: BtStrategy) => { all: BtStrategy["all"]; robust: boolean }) => {
    const vs = data.strategies.map(pick);
    const e = vs.filter((v) => v.all.trades >= 25);
    const w = vs.filter((v) => v.all.is.trades >= 30 && (v.all.is.avgReturn ?? 0) > 0 && v.all.oos.trades >= 10);
    const pos = vs.map((v) => v.all.position).filter((p) => p && p.inMarket >= p.series / 2) as NonNullable<BtStrategy["all"]["position"]>[];
    return {
      trades: vs.reduce((a, v) => a + v.all.trades, 0),
      enough: e.length, profitable: e.filter((v) => (v.all.avgReturn ?? 0) > 0).length,
      significant: e.filter((v) => (v.all.tStat ?? 0) >= m.robust.minT).length,
      robust: vs.filter((v) => v.robust).length,
      isWin: w.length, held: w.filter((v) => (v.all.oos.avgReturn ?? 0) > 0).length,
      posActive: pos.length, posUp: pos.filter((p) => p.medianReturn > 0).length,
      avg: e.length ? e.reduce((a, v) => a + (v.all.avgReturn ?? 0), 0) / e.length : null,
      winRate: e.length ? e.reduce((a, v) => a + (v.all.winRate ?? 0), 0) / e.length : null,
      perTokenMedian: (() => {
        const xs = e.filter((v) => v.all.tokensWithTrades).map((v) => v.all.totalReturn / v.all.tokensWithTrades).sort((a, b) => a - b);
        return xs.length ? xs[Math.floor(xs.length / 2)] : null;
      })(),
      perTokenTop: (() => {
        const xs = e.filter((v) => v.all.tokensWithTrades && (v.all.avgReturn ?? 0) > 0).map((v) => v.all.totalReturn / v.all.tokensWithTrades).sort((a, b) => b - a);
        return xs.length ? xs[Math.floor(xs.length / 2)] : null;
      })(),
    };
  };
  const cTrend = cmp((s) => trendOf(s));
  const cTrendR1 = data.strategies.some((s) => s.trendR1) ? cmp((s) => viewOf(s)) : null;
  const costFree = m.roundTripCostPct === 0;
  const fmtLiq = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`);
  const share = (x: number, n: number) => (n ? `${Math.round((x / n) * 100)}%` : "-");
  const months = from && to ? Math.round((to - from) / (30.44 * 86400)) : 0;
  const span = months >= 18 ? `about ${Math.round(months / 12 * 10) / 10} years` : `about ${months} months`;

  return (
    <div className="docs">
      <aside className="docs-toc" aria-label="On this page">
        <nav>
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </nav>
      </aside>

      <article className="docs-body">
        <h1 className="docs-title">Docs</h1>
        <p className="lead">
          Talons Compass turns {tested} trading strategies into one Buy, Sell or Neutral read for any Solana token, including tokenized stocks.
          This page explains how the read is made, where every number comes from, and how the strategies did in a backtest on real Solana market data.
        </p>

        <section id="what">
          <h2>About Talons Compass</h2>
          <p>
            Talons Compass gives every Solana token, from SOL to the long tail and tokenized stocks, a read of <span className="up">Buy</span>,{" "}
            <span className="down">Sell</span> or Neutral. It runs {tested} trading strategies on live Solana DEX candles from the CoinGecko API and counts
            their votes on four timeframes. Most traders look at a handful of indicators and argue with themselves; Compass runs the whole library at once and
            shows where it agrees.
          </p>
          <p>
            Around the read it adds what a trader needs before clicking buy: whether the token is safe, whether the most profitable wallets are still in,
            how far it is from its high, and what the rest of the Solana market is doing. It was built for Long Tail, the CoinGecko API hackathon on Solana.
          </p>
        </section>

        <section id="inside">
          <h2>What&apos;s inside</h2>
          <h3>Reads</h3>
          <ul>
            <li><a href="/">Direction table</a>: trending, top volume, gainers, losers, tokenized stocks and stock memes (trending tokens whose pool is paired with a tokenized stock, like SI / NVDAx, from CoinGecko&apos;s megafilter with the rwa_stock quote preset; tokens that are themselves stocks or gold are left out: xStocks and Ondo tickers, coins CoinGecko files under a tokenized stock, gold, commodity or issuer category such as Backpack Securities, and any token priced within 20% of its stock pair; the risk filters are Trending&apos;s, and the $50K liquidity floor is asked in the megafilter query so the list fills with pools that pass it), each read on four timeframes.</li>
            <li>Token pages: chart with past signals, news markers and flip prices, plain-language summary, safety panel, smart money, news and a Jupiter swap.</li>
            <li>Flip prices: the prices at which the read would change, overall and on every timeframe.</li>
            <li><a href="/wallet">Wallet read</a>, <a href="/map">Solana map</a>, <a href="/sectors">Sectors</a>, <a href="/screener">Screener</a> and the <a href="/watchlist">Watchlist</a>.</li>
          </ul>
          <h3>New tokens</h3>
          <ul>
            <li><a href="/launches">Live launches</a>: new Solana tokens as they launch, with rug signs as they trade.</li>
            <li><a href="/fresh">Fresh and safe</a>: launches from the last 24 hours, safety checked, with every reason written out.</li>
            <li><a href="/new-listings">New on CoinGecko</a>: Solana-native tokens CoinGecko listed this week.</li>
            <li><a href="/launchpads">Launchpads</a>: Pump.fun, LetsBonk, StonkFun, Bags.fm, Meteora DBC and Moonshot compared, including how many launches survive a day.</li>
          </ul>
          <h3>Trader tools</h3>
          <ul>
            <li><a href="/check">Check before buying</a>: paste a contract and your trade size for one report on what could go wrong.</li>
            <li><a href="/plan">Position planner</a>: take-profit and stop levels from the chart, sized to the risk you accept.</li>
            <li><a href="/positions">Your positions</a>: alerts when a plan&apos;s target or stop is hit, or a token starts to look like a rug.</li>
            <li><a href="/multi">Multi chart</a>, <a href="/smart">Smart money</a> and the <a href="/briefing">Solana AI briefing</a>.</li>
          </ul>
          <h3>Market</h3>
          <ul>
            <li><a href="/daily">Compass Daily</a>, <a href="/searched">Most searched</a>, <a href="/narratives">Narratives</a>, <a href="/holders">Holder growth</a>, <a href="/dilution">Supply and dilution</a>, <a href="/insiders">Insider wallets</a>, <a href="/futures">Futures</a>, <a href="/dexes">DEX share</a>, <a href="/ath">Distance from high</a>,{" "}
              <a href="/stablecoins">Stablecoin flows</a> and <a href="/treasuries">SOL treasuries</a>.</li>
          </ul>
          <h3>Everywhere else</h3>
          <ul>
            <li>The <a href="/extension">browser extension</a> puts the read next to every Solana token on X, GeckoTerminal, CoinGecko, DexScreener, Birdeye, Solscan, Telegram, Discord and Reddit.</li>
            <li><a href="/memes">Meme machine</a> turns today&apos;s live numbers into shareable memes.</li>
            <li><a href="/video">Token video</a> turns any token&apos;s chart, signals and read into a 15 second vertical video for X and TikTok.</li>
            <li>The <a href="#agents">MCP server</a> lets AI agents ask Compass for reads, scans, safety checks and trade links.</li>
          </ul>
        </section>

        <section id="principles">
          <h2>Principles</h2>
          <ul>
            <li><b>Real data only.</b> Every number comes from the CoinGecko API, Solana RPC or DefiLlama. When data is missing, the page says so instead of guessing.</li>
            <li><b>Safety first.</b> Fake volume, one-sided trading, active mint or freeze authority and honeypot flags are shown wherever a token appears.</li>
            <li><b>Real holders.</b> Top holder figures leave out liquidity pools and program vaults (their addresses sit off the ed25519 curve), burn addresses and exchange wallets.</li>
            <li><b>Native tokens.</b> A ticker maps to the Solana-native coin CoinGecko lists with that symbol, never to an unlisted copy.</li>
            <li><b>No custody.</b> Compass never holds funds or signs anything. Trades open in Jupiter with the user&apos;s own wallet.</li>
          </ul>
        </section>

        <section id="read">
          <h2>How a read is made</h2>
          <ol>
            <li>Compass finds the token&apos;s deepest Solana pool and pulls 300 candles for each timeframe: 15 minutes, 1 hour, 4 hours and 1 day.</li>
            <li>Every strategy looks at those candles and votes buy, sell, or stays out.</li>
            <li>For each timeframe, the score is (buy votes − sell votes) ÷ (buy votes + sell votes), from −1 to +1.</li>
            <li>A score of +0.15 or more reads <span className="up">Buy</span>, −0.15 or less reads <span className="down">Sell</span>, anything between reads Neutral.</li>
            <li>The overall score weights the timeframes: daily 35%, 4 hour 30%, 1 hour 20%, 15 minute 15%. Timeframes with fewer than 60 candles are left out.</li>
            <li>When at least three timeframes have a read and all of them point the same way as the overall read, it is marked <b>strong</b>.</li>
          </ol>
          <p className="muted">A read describes what the strategies see in the price history right now. It is not a forecast and not financial advice.</p>
        </section>

        <section id="token">
          <h2>Token pages and trading</h2>
          <p>
            Every token opens its own page with price, liquidity, market cap, volume, a candlestick chart from CoinGecko data and the full read: how each strategy family
            voted and the strongest individual votes with their reasons. Market cap is CoinGecko&apos;s figure (price times circulating supply); when CoinGecko
            has no circulating supply for a token, the page shows the fully diluted value instead and labels it FDV. The MC button on the chart switches the
            axis, the crosshair and every line label from price to market cap (or FDV): the candles, levels, flip prices and signals stay exactly where they are,
            since market cap is the price times a fixed supply. Next to the chart is Jupiter&apos;s own swap (Jupiter Plugin), with the token already selected.
            Jupiter finds the route and sends the trade from your wallet. Compass never holds funds and does not run a DEX or an aggregator.
          </p>
          <p>
            News from CoinGecko about the token sits on the chart as a dot, on the candle it was published in. Hovering a dot shows the headline, the
            price move over the next 24 hours and the move since. Below the chart the same stories are listed with their 24 hour move. Stories older than
            the chart are counted but not drawn; the 1d chart reaches furthest back.
          </p>
          <p>
            Under the read is a one or two sentence summary built from fixed rules, not AI: which charts say Buy or Sell, and whether the bigger trend
            (daily and 4 hour) and the short term (1 hour and 15 minute) agree. The token safety panel comes from CoinGecko&apos;s onchain token info:
            the GeckoTerminal score, whether mint and freeze authority are revoked, the honeypot flag, holder count and how much of the supply the largest
            wallets hold. The top 10 figure counts real wallets only: from CoinGecko&apos;s 40 largest holders it leaves out liquidity pools and other
            program vaults (their addresses are program derived, so they sit off the ed25519 curve), burn addresses, and wallets CoinGecko labels as
            exchanges.
          </p>
        </section>

        <section id="tools">
          <h2>How each tool works</h2>
          <p>The sections below explain how every tool picks its tokens, what it counts and where its limits are.</p>
        </section>

        <section id="launches">
          <h2>Live launches</h2>
          <p>
            The page opens a server-sent event stream from <code>/api/launches/stream</code>. That route connects to CoinGecko&apos;s WebSocket
            (<code>wss://stream.coingecko.com/v1</code>), subscribes to the <code>OnchainNewToken</code> channel filtered to Solana, and passes on
            each <code>launchpad_new</code>, <code>launchpad_graduated</code> and <code>dex_new</code> event. The key stays on the server. Each
            connection lasts 50 seconds and the browser reconnects on its own. If the WebSocket can&apos;t be reached within 6 seconds, the same route polls
            the newest Solana pools every 10 seconds instead, and the page says which mode it is in.
          </p>
          <p>
            Each card is checked 40 seconds after launch and then every 90 seconds for 15 minutes: the pool (liquidity, volume, buyers and sellers), token
            info (mint and freeze authority, honeypot flag) and the pool&apos;s liquidity removals over $100. Liquidity counts as pulled when removals add
            up to half or more of what the pool held. Counters count each token once since the page was opened.
          </p>
          <p>
            Logos come from <code>/api/launches/logo</code>, which takes a mint and nothing else. It returns CoinGecko&apos;s logo when the token has
            one. A token minutes old has none yet, so the route reads the token&apos;s own metadata from Solana RPC (the Metaplex metadata account,
            or the metadata extension of a Token-2022 mint, which new Pump.fun tokens use), follows its URI to the image, and serves it if it is a
            PNG, JPEG, WebP, GIF or AVIF under 600 KB. Only public https hosts are fetched, IPFS files
            are asked from several gateways at once (the first good answer wins, since a fresh upload is often slow on one), and a token
            without a logo shows its first letter. Every card links to the token&apos;s Compass read and passes along the pool from the stream:
            CoinGecko lists a token&apos;s pools a little after launch, so until then the token page reads that pool directly (after checking the
            token is its base token). A token minutes old has too few candles for the strategies; its page says so until it has enough.
          </p>
        </section>

        <section id="flip">
          <h2>Flip prices</h2>
          <p>
            A read describes the chart as it is; flip prices say what would change it. For each timeframe, the latest candle is given a different close
            (its high and low stretch to include it, its volume stays as it is so far) and every strategy runs again on the whole series.
            Twelve prices are tried on each side, from 1% to 30% away, and once the read changes between two of them a binary search narrows the gap to a
            fraction of a percent. For each side this gives the nearest price where the read changes at all, and separately the nearest price above where
            it turns Buy and below where it turns Sell. The overall row moves every timeframe&apos;s latest close by the same percentage and weighs the four
            reads exactly as the overall read does. The engine itself is not changed; it is only asked again with a different last close. Results are cached
            for 5 minutes, because the forming candle keeps moving them. Flip prices show on the token page as a table and as solid lines on the chart,
            in Check before buying, in the position watcher&apos;s alerts, in token videos and through the <code>get_flip_prices</code> MCP tool.
          </p>
        </section>

        <section id="check">
          <h2>Check before buying</h2>
          <p>
            The report resolves the input the same way as the browser extension, then runs nine checks on the token&apos;s deepest pool. Mint authority,
            freeze authority and the honeypot flag come from onchain token info; a failure on any of the three marks the report as red flags. The 10
            largest real wallets leave out pools, exchanges and burn addresses (30% or more is a caution, 50% fails). Liquidity under $50K is a caution,
            under $10K fails. Price impact treats the pool as constant product: buying $A against $R on the quote side (half the liquidity) pays about
            A / R above the current price, so under 1% passes and 3% or more fails; concentrated liquidity pools and Jupiter routing are usually better
            than this estimate, and pool fees come on top. Trading quality fails on fake volume or one-sided trading. Wallet counts use CoinGecko&apos;s
            count of distinct wallets that traded the pool in 24 hours when the pool reports it (buyers plus sellers counts a wallet that did both
            twice), and a pool with 1,000 or more trades a day averaging 100 or more trades per wallet is flagged as bot-made volume. When a pool under 30 days old
            reports $250K or more of liquidity that is 80% or more of the token&apos;s whole value (FDV), the pool holds nearly the whole supply and
            the figure is the token pricing itself: Liquidity fails and the price impact is marked unreliable. Smart money looks at the 20 most
            profitable wallets: half or more still holding passes, under a quarter fails (only a caution on a token trading over a month, where early winners selling is normal). A Buy read passes, Neutral is a caution, Sell fails. Sniper and
            bundle wallets are not reported by CoinGecko and are not checked. Cached for 1 minute.
          </p>
        </section>

        <section id="plan">
          <h2>Position planner</h2>
          <p>
            The planner finds support and resistance on the 1h and 4h charts (prices where the chart turned at least twice) and measures them from the
            entry, the current price unless one is given. The stop sits 0.5% under the nearest support between 1.5% and 25% below the entry, or a fixed
            15% below when there is none. The first target is the nearest resistance at least 1.5% above the entry, the second the next one at least 1%
            higher; with no resistance the targets are 2 and 3 times the risk. Half is sold at each target, so risk to reward is the average of the two
            gains over the distance to the stop. The size is the dollars at risk divided by that distance, capped at the bankroll. Exit slippage uses the
            same constant-product estimate as Check before buying.
          </p>
        </section>

        <section id="positions">
          <h2>Your positions</h2>
          <p>
            A watched position keeps its plan (entry, size, targets, stop) and the token&apos;s state when watching began, in the browser&apos;s local storage.
            Once a minute, while a Compass tab is open, the page asks <code>/api/watch</code> for the token&apos;s price, liquidity, authorities, honeypot
            flag, real top 10 share, pool flags, smart money and read, and compares. An alert fires once when the price crosses a target or the stop,
            liquidity falls 30% below its high since watching began, mint or freeze authority turns back on, the honeypot flag appears, the 10 largest
            real wallets gain 10 points, a new pool flag appears, five or more of the most profitable wallets sell out, or the overall or 4 hour read turns
            to or from Sell. Every 5 minutes the overall flip prices are fetched too, and an alert fires once when the price comes within 2% of the level
            where the overall read turns Sell (or loses Buy, when no Sell level is within 30%). Nothing is sent anywhere else, and alerts stop when every
            Compass tab is closed.
          </p>
        </section>

        <section id="searched">
          <h2>Most searched</h2>
          <p>
            Most searched takes CoinGecko&apos;s trending search list (up to 30 coins, across every chain), keeps the coins whose home chain is Solana and
            shows each one&apos;s place in the full list, price, market cap and the Compass read. A short note puts the two side by side: interest and the chart
            agree, interest is ahead of the chart, or the coin is searched while it falls. Cached for 5 minutes.
          </p>
        </section>

        <section id="launchpads">
          <h2>Launchpads</h2>
          <p>
            Each launchpad is one or more DEX ids on CoinGecko: Pump.fun (pump-fun), LetsBonk (raydium-launchlab and letsbonk-fun, merged), StonkFun
            (stonkfun), Bags.fm (bags-fm), Meteora DBC (meteora-dbc) and Moonshot (moonshot). Launch pace comes from the same feed as Live launches:
            the 100 newest Solana pools across every DEX, counting the ones on each launchpad over the hours the feed covers; a launchpad with fewer than
            two launches in that window falls back to its own newest pools, and says how long it went without one when even those are old. If the feed itself doesn&apos;t answer (a failed page is asked once more), no pace is shown at all, because the
            launchpad lists sorted by creation time lag far behind on busy launchpads; that answer is cached for one minute instead of five. Today&apos;s volume adds up the 40 busiest pools created in the last 24
            hours, without fake-volume, staged or one-sided pools (the best launch of the day comes from the same clean list); it is trading on the launchpad itself, before graduation. For survival, up to 30 tokens
            created just over 24 hours ago are looked up together with their top pools on every DEX; a token is alive if its busiest pool traded $50 or
            more in the last hour. A launchpad with no launch in the last day shows no pace and no survival rate, instead of numbers built from old
            launches. Cached for 5 minutes.
          </p>
        </section>

        <section id="ath">
          <h2>Distance from high</h2>
          <p>
            The list comes from CoinGecko markets for the Solana ecosystem, by market cap, kept to coins whose home chain is Solana, without stablecoins
            and wrapped tokens, over $10M market cap. Distance is CoinGecko&apos;s all-time-high change; &ldquo;back to high&rdquo; is the all-time high
            divided by the price. Reads load token by token from the same endpoint as the browser extension. Cached for 10 minutes.
          </p>
        </section>

        <section id="holders">
          <h2>Holder growth and dilution</h2>
          <p>
            Holder growth reads CoinGecko&apos;s onchain holder history (7 days, in beta) for up to 60 trending and most traded Solana tokens. The change
            over 24 hours compares the latest count with the last point at least a day earlier; the 7 day change uses the first point when the history
            covers six days or more. Tokens without history are left out. Supply and dilution uses CoinGecko markets: circulating supply over total supply
            (max supply when total is missing), and fully diluted value over market cap. Under 50% circulating or a ratio of 3x or more is flagged.
            Tokens under $5M market cap or without a verified circulating supply are left out. Both are cached for 30 minutes.
          </p>
          <p>
            Every token page also has a link preview image: the logo, price, 24 hour change and the read on all four timeframes, drawn on the server when
            the link is shared and cached for 10 minutes.
          </p>
        </section>

        <section id="insiders">
          <h2>Insider wallets</h2>
          <p>
            For the 80 largest Solana-native tokens, Compass asks CoinGecko&apos;s supply breakdown for the wallets that hold non-circulating supply and keeps
            those with Solana addresses; coins without a breakdown are remembered for 6 hours. For each token with wallets, the 6 largest are checked with
            onchain transfers by wallet, filtered to the token, over the last 30 days. A move out goes to another insider wallet, to an exchange (when the
            receiver is labelled as an exchange among the token&apos;s 40 largest holders) or elsewhere. Supply leaving means moves out of the insider set add
            up to 1% of total supply or more, or any amount went to an exchange; moves only between insider wallets are shown as moving between insiders.
            Dollar values use the coin&apos;s current price. The transfer data has no address labels, so exchange deposits that aren&apos;t among the top
            holders show as other addresses. Cached for 30 minutes.
          </p>
        </section>

        <section id="futures">
          <h2>Futures</h2>
          <p>
            The list asks CoinGecko&apos;s derivatives data per underlying coin for SOL and every Solana-native coin in the Solana ecosystem category, and
            keeps those with open interest. Open interest, its 1 hour and 24 hour change, funding and futures volume are CoinGecko&apos;s totals across the
            exchanges it tracks. CoinGecko doesn&apos;t say whether funding comes as a percent or a fraction; when the middle value is under 0.002 it is
            read as a fraction and shown as a percent. Funding of +0.02% or more counts as crowded long and -0.01% or less as crowded short; with a Sell or
            Buy read against it, the token is flagged. An open interest rise of 25% or more in 24 hours is noted. There is no liquidation data in the API, so
            none is shown. Cached for 5 minutes.
          </p>
        </section>

        <section id="dexes">
          <h2>DEX share</h2>
          <p>
            DEX share reads the 200 busiest Solana pools by 24 hour volume (ten pages of <code>/onchain/networks/solana/pools</code>), drops pools whose
            volume looks fake (more than 50 times their liquidity, or over $1M a wallet, or $50K or more traded by five wallets or fewer), and groups the rest by DEX family. Each DEX&apos;s share is its volume over the total, for the
            last 24 hours, 6 hours and hour. The change column is the 6 hour share minus the 24 hour share, because CoinGecko has no per-DEX history to
            compare against yesterday. Small DEXes outside the busiest pools read lower than their real share. Cached for 5 minutes.
          </p>
        </section>

        <section id="multi">
          <h2>Multi chart</h2>
          <p>
            Each panel resolves its token with the same lookup as the browser extension (<code>/api/badge</code>): a cashtag goes to the Solana-native coin
            CoinGecko lists with that symbol (tokenized stocks like NVDAx through CoinGecko&apos;s xStocks list), an address is tried as a mint and then as a pool. The chart and past signal arrows are the token page&apos;s, in
            a compact form. Panels refresh every 2 minutes while the tab is visible, and only re-fetch what the CDN has not cached.
          </p>
        </section>

        <section id="new-listings">
          <h2>New on CoinGecko</h2>
          <p>
            New on CoinGecko starts from CoinGecko&apos;s list of its newest coins on every chain and keeps the last 7 days. Each coin is matched to a
            Solana mint with the coin index (refreshed every 6 hours); coins newer than the index are fetched one by one. Only coins whose home chain is
            Solana are kept, up to 40. Prices come from CoinGecko markets, the checks from onchain token info and the top 40 holders. Cached for 10 minutes.
          </p>
        </section>

        <section id="fresh">
          <h2>Fresh and safe</h2>
          <p>
            Fresh and safe asks CoinGecko&apos;s megafilter for Solana pools under 24 hours old with at least $10K of liquidity and 24 hour volume, sorted
            by volume, three pages deep. One row is kept per token. Tokens with a CoinGecko coin page are dropped, and so is any token whose oldest pool is
            more than 26 hours old. New tokens that share a name with another new mint in the list are flagged as copycats. Up to 36 tokens are checked:
            mint and freeze authority and the honeypot flag from onchain token info, fake volume, fake liquidity, staged prices, copycats and
            one-sided trading from the pool, liquidity under $50K as a caution, and the 10 largest real wallets from the top 40 holders (30% or more is a
            caution, 50% or more fails). A failed check marks the token Failed and it is not read; an unknown value is a caution. The list is cached for
            5 minutes.
          </p>
        </section>

        <section id="memes">
          <h2>Meme machine</h2>
          <p>
            The meme machine asks the other Compass routes for today&apos;s numbers (Compass Daily, launchpads, futures, most searched, distance from
            high, holder growth and SOL&apos;s flip prices) and turns each one that has something to say into a meme: how many tokens the launchpads make a
            day and how few survive, futures traders crowded against the read, the top gainer the strategies don&apos;t believe, a token everyone
            searches while it reads Sell, the biggest drop drawn as expectation against reality from its real hourly closes, how far a big token is from
            its high, a week of stablecoin flows, holders rising while the price falls, how close SOL is to a flip price, a sector tier list and the
            companies holding SOL. A meme only appears when its numbers are there; nothing is filled in. The templates are drawn on a canvas in the
            browser at 1080 by 1080, and every caption has a few versions. The set is cached for 15 minutes.
          </p>
        </section>

        <section id="video">
          <h2>Token video</h2>
          <p>
            Token video draws a 15 second, 1080 by 1920 clip in the browser, frame by frame, on a canvas. It uses the same data as the token page: the
            token and its read from <code>/api/badge</code>, the last 120 candles of the chosen timeframe from CoinGecko&apos;s onchain OHLCV, and the
            points where the read changed side from <code>/api/signals</code>. The chart plays over about eight seconds and each signal arrow lands when
            the chart reaches its candle; then the four timeframes appear and a closing card shows the overall read, its score and the summary. Frames are
            encoded to H.264 with the browser&apos;s WebCodecs encoder and packed into an MP4 file, faster than real time. Browsers without WebCodecs record
            the canvas while it plays instead, which can give a WebM file that X doesn&apos;t accept. Logos pass through a small server route that only
            fetches CoinGecko and GeckoTerminal images, because a canvas with an image from another site can&apos;t be saved. Nothing is uploaded; the file
            stays in the browser until you download or share it.
          </p>
        </section>

        <section id="extension">
          <h2>Browser extension</h2>
          <p>
            The Compass Everywhere extension runs on X, Telegram Web, Discord, Reddit, DexScreener, GeckoTerminal, CoinGecko, Birdeye and Solscan. It scans the text of those pages for cashtags (two to ten characters, any case) and base58 strings
            of 32 to 44 characters, and links to token pages that show a shortened address, skipping inputs, editable fields and code. Fiat, stablecoins and well known coins from other chains are never looked
            up. Each match visible on screen sends one request to <code>/api/badge</code>: an address is tried as a token mint, then as a pool; a
            cashtag goes through CoinGecko search and is accepted only when the matching coin&apos;s home chain is Solana, best market cap rank first;
            tokenized stocks (NVDAx, SPYx) are found through CoinGecko&apos;s xStocks list. On DEX token pages and CoinGecko coin pages (the mint comes from the page&apos;s Solscan link) a floating pill shows the read for the
            page&apos;s token, and a mark is placed next to the token&apos;s name in the page heading and next to its shortened address
            (&quot;EKpQ...zcjm&quot;). DexScreener writes addresses in lower case in its own links, so the pill takes the real spelling from the page&apos;s
            Solscan link.
            The answer is the same read, summary and pool risk flags as the token page, cached for two minutes on the CDN and three minutes in the
            extension. Hovering or clicking a mark opens a card with the read on all four timeframes, the summary, the GeckoTerminal score, mint and
            freeze authority, the top 10 real wallets, smart money and liquidity, with links to the token page, Check before buying and Jupiter.{" "}
            <a href="https://chromewebstore.google.com/detail/ogclggbjbdajhmgjlbpddheapignamci" target="_blank" rel="noopener noreferrer">Add it from the Chrome Web Store</a>.
          </p>
        </section>

        <section id="narratives">
          <h2>Narratives</h2>
          <p>
            Narratives starts from CoinGecko&apos;s onchain categories, sorted by volume and by 6 hour volume growth. Categories about stablecoins, wrapped or
            staked assets, lending and real world assets are skipped, and so are those under $250K of daily volume. For each of up to 36 categories, its
            20 busiest pools are fetched and the Solana ones kept, without high risk pools or stablecoins; a category needs at least three to be listed.
            Volume change is CoinGecko&apos;s figure for the whole category across chains. The eight hottest narratives read up to eight of their Solana
            tokens each and average the overall scores.
          </p>
        </section>

        <section id="daily">
          <h2>Compass Daily</h2>
          <p>
            Compass Daily calls the same endpoints the other tools use (SOL read, sector scans, gainers and losers, stablecoin flows, SOL treasuries and the
            AI briefing) and writes the report from fixed rules: a sector average of ±0.15 or more is Buy or Sell, the market leans one way when more than
            half of the sectors agree, and is mostly neutral when more than half show no direction. The report and its X thread are cached for 30
            minutes. Every number in it links back to the tool it came from. The market mood line reads CoinGecko&apos;s Fear &amp; Greed Index:
            today&apos;s value from the global market endpoint and the last 30 days from its history endpoint; it covers the whole crypto market, not
            only Solana.
          </p>
        </section>

        <section id="briefing">
          <h2>Solana AI briefing and token news</h2>
          <p>
            The briefing reads CoinGecko&apos;s latest AI-generated coin insights and keeps the ones that mention SOL or a token whose home chain is Solana;
            CoinGecko lists a coin&apos;s home chain first, so bridged coins like USDC are left out. Every Solana token an insight mentions gets the Compass
            read. Solana news comes from CoinGecko&apos;s news feed. Token pages show the insights, news and guides CoinGecko has for that coin. Insights are
            written by AI and can be wrong.
          </p>
        </section>

        <section id="smart">
          <h2>Smart money</h2>
          <p>
            Smart money lists the 50 most profitable wallets on a token from CoinGecko&apos;s onchain trader data (beta), which covers tokens created after
            September 1, 2023 and leaves out stablecoins and wrapped SOL. A wallet is Holding when its balance is at least half of the tokens it bought,
            Trimming when less than half but more than 2% is left, and Exited below that. The headline counts this for the 20 wallets with the highest
            realized profit and sets it next to the Compass read. The wallet view uses CoinGecko&apos;s wallet profit and loss, balances and trades on
            Solana; holdings worth at least $50K of pool liquidity get a Compass read.
          </p>
        </section>

        <section id="stablecoins">
          <h2>Stablecoin flows</h2>
          <p>
            Stablecoin supply on Solana and its daily, weekly and monthly change come from DefiLlama&apos;s free stablecoins API, counting coins in
            circulation; non-dollar coins are converted at their price. The amount minted on Solana is read live from Solana RPC and also counts coins
            the issuer holds but has not released, so it can be higher. Prices come from CoinGecko, and a price 0.5% or more away from $1 is marked as off
            peg. The weekly flow chart is the change in total supply on Solana from one week to the next.
          </p>
        </section>

        <section id="treasuries">
          <h2>SOL treasuries</h2>
          <p>
            The SOL treasuries tool, in the Tools menu, lists every public company CoinGecko tracks with SOL on its balance sheet. Profit or loss is the
            current value of the SOL minus the total cost the company disclosed; companies with no disclosed cost are shown as not disclosed and left out
            of the total. mNAV comes from CoinGecko: the company&apos;s market value divided by the value of its crypto. The history chart sums each
            company&apos;s reported balance, carried forward between reports, and draws the SOL price over the last two years beside it.
          </p>
        </section>

        <section id="map">
          <h2>Solana map</h2>
          <p>
            The map reuses the cached sector and top volume scans plus SOL, so it loads as fast as those pages. Each token sits in one group: its sector
            if it has one, otherwise SOL and top volume. Box area grows with the square root of 24 hour volume in the token&apos;s deepest Solana pool, so a
            few giants do not hide everything else. Inside the ±0.15 Neutral band boxes stay pale; Buy and Sell reads start clearly colored and get
            darker toward ±0.60. The headline weights every read by volume.
          </p>
        </section>

        <section id="screener">
          <h2>Screener and movers</h2>
          <p>
            The Screener sends your pool filters (liquidity, volume, FDV, pool age, price change, holders, top 10 share and CoinGecko&apos;s quality checks)
            to CoinGecko&apos;s onchain megafilter, 20 pools at a time, and reads every match. The read and the high risk filter then run in the browser,
            so the page says how many pools each one hid. Besides the usual flags, a pool under a week old that fewer than 50 wallets traded for $50K or
            more, a price up 500 times in a day, a new pool whose liquidity is 80% or more of the token&apos;s whole value, and this week&apos;s tokens that share a name with another mint in the same results (copycats) count as
            high risk. Stablecoin pools are left out, since a read on a stablecoin means nothing. The Momentum preset only takes pools at least 3 days old. When only a maximum price change is set, the minimum is sent as -100%.
            Gainers and Losers on the Direction page start from CoinGecko&apos;s top gainers and losers,
            keep the coins that have a Solana mint, and fill the list from the Solana ecosystem category, because only a few of the biggest movers on
            all chains trade on Solana. Coins need $50K of daily volume and a Solana pool with no risk flags.
          </p>
        </section>

        <section id="levels">
          <h2>Support and resistance</h2>
          <p>
            Turned on from the chart, levels come from the candles of the timeframe on screen. A swing high or low is a candle higher or lower than the
            three or four candles on each side. Swing points within a tolerance of 0.6 times the average true range (at least 0.4% of the price) are
            grouped, and a group needs two or more points to count. The three nearest levels on each side of the price are drawn. When no level repeats
            on one side, the lowest low or highest high of the window is shown instead and labelled as a range edge. Levels describe where the price
            turned before; they are not a forecast.
          </p>
        </section>

        <section id="sectors">
          <h2>Sectors</h2>
          <p>
            The Sectors tab reads five CoinGecko categories: Solana meme coins, AI agents, DePIN, DeFi and tokenized stocks. For each, the largest coins by
            market cap that trade on Solana with at least $50K of daily pool volume and no risk flags get the full read, up to eight per sector. The sector
            score is the average of their overall scores, with the same ±0.15 cut-off for Buy and Sell. Dollar-pegged yield tokens, staked SOL and LP index
            tokens are skipped because their price follows other assets.
          </p>
        </section>

        <section id="wallet">
          <h2>Wallet read</h2>
          <p>
            Connect Phantom, Solflare or Backpack, or paste any address. Balances come straight from Solana (SOL, SPL tokens and Token-2022 tokens such as xStocks).
            CoinGecko prices each holding and gives its deepest pool, which is read like any other token. The wallet needle is the average of the holdings&apos; scores,
            weighted by dollar value. Exchange and program wallets with hundreds of thousands of token accounts are too large to read in one request;
            the page says so instead of failing. Nothing is signed or sent.
          </p>
        </section>

        <section id="data">
          <h2>Data and endpoints</h2>
          <p>All market data comes from the CoinGecko API. Calls run on the server, so the API key never reaches the browser.</p>
          <div className="sheet">
            <table className="grid docs-table docs-endpoints">
              <thead><tr><th>CoinGecko endpoint</th><th>Used for</th></tr></thead>
              <tbody>
                {ENDPOINTS.map(([e, u]) => <tr key={e}><td><code>{e}</code></td><td>{u}</td></tr>)}
              </tbody>
            </table>
          </div>
          <p className="muted">Other sources: Solana RPC for wallet balances and stablecoin supply minted on Solana, and DefiLlama for stablecoin supply history.</p>
        </section>

        <section id="built">
          <h2>Built during the hackathon</h2>
          <ul>
            <li>the CoinGecko data layer and every API route</li>
            <li>the direction engine that turns strategy votes into timeframe and overall reads</li>
            <li>the direction table, token lists, tokenized stocks, search and watchlist</li>
            <li>the token page: chart, signal arrows, support and resistance, summary, safety panel and Jupiter swap</li>
            <li>the wallet read, Solana map, Sectors and Screener</li>
            <li>Live launches, Fresh and safe, New on CoinGecko and Launchpads</li>
            <li>Flip prices, Check before buying, the Position planner, the position watcher, Multi chart, Smart money and the Solana AI briefing</li>
            <li>Compass Daily, Most searched, Narratives, Holder growth, Supply and dilution, Insider wallets, Futures, DEX share, Distance from high, Stablecoin flows and SOL treasuries</li>
            <li>the read band, the grouped Tools menu, link preview images, token videos, the meme machine and the browser extension</li>
            <li>the MCP server, the backtest engine and this page</li>
          </ul>
          <p>
            The strategy library (<code>lib/strategies</code>, <code>lib/registry.ts</code>, <code>lib/indicators.ts</code>) implements 276 ready-made,
            widely known trading strategies (Ichimoku, RSI, Wyckoff, smart money concepts and more).
          </p>
        </section>

        <section id="agents">
          <h2>For AI agents (MCP)</h2>
          <p>
            Compass is also an MCP server, so AI agents such as Claude can call it as a tool: read any Solana token, scan the market for the strongest reads,
            read a wallet, pull the signal history behind the chart arrows, or check the backtest. It is read only. For trades it returns a Jupiter link that
            the user opens and signs with their own wallet; it never asks for keys or holds funds.
          </p>
          <AgentConnect tools={TOOLS.map((t) => ({ name: t.name, description: t.description }))} />
        </section>

        <section id="backtest">
          <h2>Backtest</h2>
          <p>
            Every strategy was replayed bar by bar on {data.tokens.length} Solana tokens on {tfs.join(" and ")} candles, from {day(from)} to {day(to)} ({span}),
            with a trend filter on every entry. Each strategy is tested two ways, and the Compass read is scored on its own.
          </p>
          <h3>Trades</h3>
          <ul>
            <li>At each bar a strategy only sees the last {m.warmupBars} candles up to that bar. Nothing from the future leaks in.</li>
            <li>A buy signal is taken only while the price is above its {m.warmupBars}-bar average, a sell signal only while it is below (trend filter).</li>
            <li>A signal opens a trade at that bar&apos;s close and exits at the strategy&apos;s own stop, or at its target. Two targets are tested: the strategy&apos;s own first target, and a 1R target one stop-distance away. If stop and target are touched in one bar, the stop counts first.</li>
            <li>A trade still open after {m.maxHoldBars} bars closes at the market. One trade at a time per strategy and token.</li>
            <li>{costFree ? "Results are before trading costs: no swap fees or slippage are deducted." : `Every trade pays ${m.roundTripCostPct}% for swap fees and slippage.`} Sell signals are scored as short trades.</li>
          </ul>
          <h3>Positions</h3>
          <p>
            Closer to how a spot trader on Solana would use a strategy: a buy vote (above the trend average) buys the token and holds it,
            a sell vote moves to cash, no vote keeps the position. A new position is kept at least {m.minHoldBars} bars{costFree ? "" : `, and every buy or sell pays ${m.switchCostPct}%`}.
            This gives an equity curve per token, with return, Sharpe ratio, maximum drawdown and time in the market.
          </p>
          <h3>Robustness checks</h3>
          <ul>
            <li><b>Out of sample:</b> every series is split in time. The first {Math.round(m.inSampleShare * 100)}% and the last {Math.round((1 - m.inSampleShare) * 100)}% are reported separately, so you can see whether a result survives on data it was not picked on.</li>
            <li><b>Statistical significance:</b> the t-stat of the average trade. At {m.robust.minT} or more, the average is unlikely to be luck.</li>
            <li><b>Consistency:</b> on how many token and timeframe series the strategy&apos;s trades added up to a profit, so one lucky token cannot carry the result.</li>
          </ul>
          <p className="muted">
            Generated {new Date(data.generatedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC from the {data.source}. No synthetic or filled-in data is used:
            a token or timeframe without enough real candles is left out and listed below.
          </p>
          {(() => {
            const best = cTrendR1 ?? cTrend;
            const label = cTrendR1 ? "with the trend filter and 1R target" : "with the trend filter";
            return (
              <div className="bt-kpis bt-kpis-4">
                <div><b>{tested}</b><span>strategies tested</span></div>
                <div><b className="up">{signed(best.perTokenTop)}</b><span>median return per token of the profitable strategies{costFree ? ", before costs" : ""}</span></div>
                <div><b>{best.profitable} of {best.enough}</b><span>in profit {label}{costFree ? ", before costs" : ""} (25+ trades)</span></div>
                <div><b>{best.robust}</b><span>pass every robustness check {label}</span></div>
              </div>
            );
          })()}
        </section>

        <section id="coverage">
          <h2>Tokens and data</h2>
          <div className="sheet">
            <table className="grid docs-table">
              <thead>
                <tr><th>Token</th><th>Group</th><th>Pool liquidity</th>{tfs.map((tf) => <th key={tf}>{tf} candles</th>)}<th>Period</th></tr>
              </thead>
              <tbody>
                {data.tokens.map((t) => (
                  <tr key={t.mint}>
                    <td style={{ fontWeight: 600 }} title={t.mint}>{t.symbol}</td>
                    <td className="muted">{t.group}</td>
                    <td>{fmtLiq(t.liquidity)}</td>
                    {tfs.map((tf) => { const s = t.series.find((x) => x.tf === tf); return <td key={tf} title={s ? `${day(s.from)} to ${day(s.to)}` : ""}>{s ? s.candles.toLocaleString("en-US") : "-"}</td>; })}
                    <td className="muted">{t.series.length ? `${day(Math.min(...t.series.map((x) => x.from)))} to ${day(Math.max(...t.series.map((x) => x.to)))}` : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.skipped.length > 0 && (
            <p className="muted">Left out: {data.skipped.map((s) => `${s.symbol} (${s.reason})`).join(", ")}.</p>
          )}
        </section>

        {(
          <section id="trend">
            <h2>Trend filter and exits</h2>
            <p>
              Every result on this page uses a trend filter: a buy signal is only taken while the price is above its {m.warmupBars}-bar average,
              and a sell signal only while it is below. Exits are never filtered. The live reads on this site do not use the filter.
              Trades are tested with two exit rules, shown side by side below.
            </p>
            <div className="sheet">
              <table className="grid docs-table">
                <thead>
                  <tr><th>Measure</th><th>Strategy target</th>{cTrendR1 && <th>1R target</th>}</tr>
                </thead>
                <tbody>
                  {([
                    ["Simulated trades", (c: ReturnType<typeof cmp>) => c.trades.toLocaleString("en-US")],
                    [`Strategies in profit${costFree ? "" : " after costs"} (25+ trades)`, (c: ReturnType<typeof cmp>) => `${c.profitable} of ${c.enough}`],
                    ["Return per token, median of profitable strategies", (c: ReturnType<typeof cmp>) => signed(c.perTokenTop)],
                    ["Return per token, median of all strategies", (c: ReturnType<typeof cmp>) => signed(c.perTokenMedian)],
                    ["Average win rate", (c: ReturnType<typeof cmp>) => pct(c.winRate)],
                    ["Average return per trade, across strategies", (c: ReturnType<typeof cmp>) => signed(c.avg)],
                    [`t-stat of ${m.robust.minT} or more`, (c: ReturnType<typeof cmp>) => String(c.significant)],
                    ["Profitable on the first 70% and still on the last 30%", (c: ReturnType<typeof cmp>) => `${c.held} of ${c.isWin}`],
                    ["Positions test: median return above zero", (c: ReturnType<typeof cmp>) => `${c.posUp} of ${c.posActive}`],
                    ["Robust (passes every check)", (c: ReturnType<typeof cmp>) => String(c.robust)],
                  ] as [string, (c: ReturnType<typeof cmp>) => string][]).map(([label, f]) => (
                    <tr key={label}>
                      <td>{label}</td>
                      <td>{f(cTrend)}</td>
                      {cTrendR1 && <td>{f(cTrendR1)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted">
              The 1R target exits a trade when it has moved one stop-distance in its favor (a 1:1 reward to risk) instead of at the strategy&apos;s own target.
              It is hit more often, so win rates rise, but each win is smaller; read the win rate together with the average return.
              Use the switches above the table under Every strategy to see each strategy with either exit.
            </p>
          </section>
        )}

        <section id="robust">
          <h2>Robust strategies</h2>
          <p>
            A strategy is marked robust only if it passes every check at once: at least {m.robust.minTrades} trades, a positive average{costFree ? "" : " after costs"} on both the first {Math.round(m.inSampleShare * 100)}%
            and the last {Math.round((1 - m.inSampleShare) * 100)}% of the data (with {m.robust.minOosTrades}+ trades in the last part), a t-stat of {m.robust.minT} or more,
            and a profit on at least {Math.round(m.robust.minTokenShare * 100)}% of the token series it traded.
          </p>
          {robust.length ? (
            <div className="sheet">
              <table className="grid docs-table">
                <thead><tr><th>Strategy</th><th>Family</th><th>Test</th><th>Trades</th><th>Avg per trade</th><th>First 70%</th><th>Last 30%</th><th>t-stat</th><th>Tokens in profit</th></tr></thead>
                <tbody>
                  {robust.map((s) => (
                    <tr key={s.key}>
                      <td style={{ fontWeight: 600 }}>{s.name}</td>
                      <td className="muted">{s.categoryLabel}</td>
                      <td className="muted">{s.variant}</td>
                      <td>{s.all.trades.toLocaleString("en-US")}</td>
                      <td className="up">{signed(s.all.avgReturn)}</td>
                      <td className="up">{signed(s.all.is.avgReturn)}</td>
                      <td className="up">{signed(s.all.oos.avgReturn)}</td>
                      <td>{s.all.tStat?.toFixed(2)}</td>
                      <td>{s.all.tokensProfitable} of {s.all.tokensWithTrades}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="sheet empty">No strategy passed every check in this backtest. Results that look good on one measure did not hold on the others.</div>
          )}
        </section>

        <section id="oos">
          <h2>Did results hold up?</h2>
          <p>
            This is the overfitting check. Of the <b>{isWinners.length}</b> strategies that made money on the first {Math.round(m.inSampleShare * 100)}% of the data,
            <b> {heldUp.length} ({share(heldUp.length, isWinners.length)})</b> still made money on the last {Math.round((1 - m.inSampleShare) * 100)}%.
            For comparison, <b>{turned.length} of {isLosers.length} ({share(turned.length, isLosers.length)})</b> strategies that lost money on the first part made money on the last part.
          </p>
          <p className="muted">
            If good early results carried real information, the first number would be clearly higher than the second. When the two are close, past winners were
            mostly lucky, and ranking strategies by past returns alone would not help. {significant.length} of {enough.length} strategies with 25+ trades have a t-stat of {m.robust.minT} or more.
          </p>
        </section>

        <section id="accuracy">
          <h2>How often the read was right</h2>
          <p>
            At every bar all strategies voted and the votes were turned into a read exactly as on the live site. Each read was checked against the price {m.horizonBars} bars later.
            A Buy read counts as right if the price was higher, a Sell read if it was lower. The base rate shows how often the price simply rose over the same span.
          </p>
          <div className="sheet">
            <table className="grid docs-table">
              <thead>
                <tr><th>Timeframe</th><th>Checked after</th><th>Buy reads</th><th>Buy right</th><th>Avg move after Buy</th><th>Sell reads</th><th>Sell right</th><th>Avg move after Sell</th><th>Price rose (base rate)</th></tr>
              </thead>
              <tbody>
                {tfs.map((tf) => {
                  const r = data.read[tf];
                  return (
                    <tr key={tf}>
                      <td style={{ fontWeight: 600 }}>{tf}</td>
                      <td className="muted">{horizonText(tf)}</td>
                      <td>{r.buy.n.toLocaleString("en-US")}</td>
                      <td>{pct(r.buy.hitRate)}</td>
                      <td className={(r.buy.avgForward ?? 0) >= 0 ? "up" : "down"}>{signed(r.buy.avgForward)}</td>
                      <td>{r.sell.n.toLocaleString("en-US")}</td>
                      <td>{pct(r.sell.hitRate)}</td>
                      <td className={(r.sell.avgForward ?? 0) <= 0 ? "up" : "down"}>{signed(r.sell.avgForward)}</td>
                      <td className="muted">{pct(r.baseline.upRate)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted">
            A Buy read adds information when it is right more often than the base rate, and when the average move after it is higher than after a Sell read.
            If the numbers sit close to the base rate, the read mostly reflects the trend of the period rather than an edge.
          </p>
        </section>

        <section id="families">
          <h2>Results by strategy family</h2>
          <div className="sheet">
            <table className="grid docs-table">
              <thead><tr><th>Family</th><th>Strategies</th><th>Trades</th><th>Win rate</th><th>Avg per trade</th><th>Return per token</th></tr></thead>
              <tbody>
                {cats.map((c) => (
                  <tr key={c.label}>
                    <td style={{ fontWeight: 600 }}>{c.label}</td>
                    <td>{c.strategies}</td>
                    <td>{c.trades.toLocaleString("en-US")}</td>
                    <td>{pct(c.winRate)}</td>
                    <td className={(c.avg ?? 0) > 0 ? "up" : (c.avg ?? 0) < 0 ? "down" : ""}>{signed(c.avg)}</td>
                    <td className={(c.perToken ?? 0) > 0 ? "up" : (c.perToken ?? 0) < 0 ? "down" : ""} style={{ fontWeight: 600 }}>{signed(c.perToken)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="strategies">
          <h2>Every strategy</h2>
          <p>
            Switch between the two tests and the two exit rules, filter by timeframe or family, and sort by any column. Return per token is the sum of all trade returns on one token and timeframe over the whole period, averaged over the series the strategy traded; it is a simple sum, not compounded. Win rate counts trades that ended in profit{costFree ? "" : " after costs"}.
            Hover a column name for its definition.
          </p>
          <BacktestTable strategies={tableData} timeframes={tfs} />
        </section>

        <section id="limits">
          <h2>Limits of this backtest</h2>
          <ul>
            <li>It covers {data.tokens.length} established Solana tokens over {span}. Tokens younger than the window are tested on the history they have. Brand new tokens behave differently and are not part of it.</li>
            {!tfs.includes("1d") && <li>The daily timeframe needs more than 180 days of history, which the public API does not provide. Run the backtest with a CoinGecko Analyst key to include it.</li>}
            <li>One stretch of the market does not promise the same results later, even with the out-of-sample check.</li>
            <li>{costFree
              ? "No trading costs are deducted. Real swaps on Solana cost roughly 0.1% to 1% per round trip depending on pool depth, which lowers every return shown here, most of all for strategies that trade often with small targets."
              : "Fills are simulated at candle prices with a flat cost. Real swaps can slip more on thin pools."}</li>
            <li>Each strategy is tested alone at full size. Real trading combines signals and sizes risk.</li>
            <li>Nothing here is financial advice.</li>
          </ul>
        </section>

        <section id="rerun">
          <h2>Run the backtest yourself</h2>
          <p>The backtest is part of the repository. With a CoinGecko API key it uses the CoinGecko Pro API and reaches further back in history.</p>
          <pre className="docs-code"><code>{`COINGECKO_API_KEY=your_key npm run backtest                          # about six months, 1h and 4h, before costs
COINGECKO_API_KEY=your_key npm run backtest -- --cost=0.5             # deduct 0.5% per round trip
COINGECKO_API_KEY=your_key npm run backtest -- --years=2 --parallel=4  # two years, 4h and 1d`}</code></pre>
          <p className="muted">It rewrites <code>data/backtest.json</code>, which this page reads. The engine is in <code>lib/backtest.ts</code> and the token basket in <code>scripts/backtest.ts</code>.</p>
        </section>
      </article>
    </div>
  );
}
