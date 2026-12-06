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
  ["what", "What Talons Compass does"],
  ["read", "How a read is made"],
  ["token", "Token pages and trading"],
  ["wallet", "Wallet read"],
  ["data", "Data and endpoints"],
  ["agents", "For AI agents (MCP)"],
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
          <h2>What Talons Compass does</h2>
          <p>
            Most traders look at a handful of indicators and argue with themselves. Compass runs the whole library at once: trend following, momentum,
            mean reversion, smart money concepts, candle patterns, volume, memecoin-specific setups and more. Each strategy casts a vote, and the votes are
            counted into a read you can take in at a glance.
          </p>
          <ul>
            <li><b>Direction:</b> trending tokens, the most traded tokens and tokenized stocks on Solana, each with a read on four timeframes.</li>
            <li><b>Token page:</b> chart, full read and an embedded Jupiter swap for one token.</li>
            <li><b>Wallet:</b> the read for every holding in a Solana wallet, weighted by value.</li>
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
            <li>When at least three timeframes agree with the overall read, it is marked <b>strong</b>.</li>
          </ol>
          <p className="muted">A read describes what the strategies see in the price history right now. It is not a forecast and not financial advice.</p>
        </section>

        <section id="token">
          <h2>Token pages and trading</h2>
          <p>
            Every token opens its own page with price, liquidity, volume, a candlestick chart from CoinGecko data and the full read: how each strategy family
            voted and the strongest individual votes with their reasons. Next to the chart is Jupiter&apos;s own swap (Jupiter Plugin), with the token already selected.
            Jupiter finds the route and sends the trade from your wallet. Compass never holds funds and does not run a DEX or an aggregator.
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

        <section id="extension">
          <h2>Browser extension</h2>
          <p>
            The Compass Everywhere extension scans the text of the pages it runs on for cashtags (uppercase, two to ten characters) and base58 strings
            of 32 to 44 characters, skipping inputs, editable fields and code. Fiat, stablecoins and well known coins from other chains are never looked
            up. Each match visible on screen sends one request to <code>/api/badge</code>: an address is tried as a token mint, then as a pool; a
            cashtag goes through CoinGecko search and is accepted only when the matching coin&apos;s home chain is Solana, best market cap rank first.
            The answer is the same read, summary and pool risk flags as the token page, cached for two minutes on the CDN and three minutes in the
            extension. Hovering a dot also loads the safety panel and smart money for that token.{" "}
            <a href="/extension">Install it</a>.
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
            minutes. Every number in it links back to the tool it came from.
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
            so the page says how many pools each one hid. Gainers and Losers on the Direction page start from CoinGecko&apos;s top gainers and losers,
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
            weighted by dollar value. Nothing is signed or sent.
          </p>
        </section>

        <section id="data">
          <h2>Data and endpoints</h2>
          <p>All market data comes from the CoinGecko API. Calls run on the server, so the API key never reaches the browser.</p>
          <div className="sheet">
            <table className="grid docs-table">
              <thead><tr><th>CoinGecko endpoint</th><th>Used for</th></tr></thead>
              <tbody>
                <tr><td><code>/onchain/networks/solana/pools/&#123;pool&#125;/ohlcv/&#123;timeframe&#125;</code></td><td>Candles for every read, the chart and the backtest</td></tr>
                <tr><td><code>/onchain/networks/solana/trending_pools</code></td><td>Trending list</td></tr>
                <tr><td><code>/coins/markets?category=solana-ecosystem&amp;order=volume_desc</code></td><td>Top volume list (CoinGecko-listed tokens only)</td></tr>
                <tr><td><code>/onchain/search/pools</code></td><td>Search</td></tr>
                <tr><td><code>/search</code>, <code>/onchain/networks/solana/pools/&#123;pool&#125;</code></td><td>Browser extension: cashtag to Solana-native coin, pool links to tokens</td></tr>
                <tr><td><code>/onchain/networks/solana/tokens/&#123;mint&#125;/pools</code></td><td>Deepest pool for a token</td></tr>
                <tr><td><code>/onchain/networks/solana/tokens/multi/&#123;mints&#125;</code></td><td>Wallet holdings: price, name and pool</td></tr>
                <tr><td><code>/coins/markets?category=xstocks-ecosystem</code></td><td>Tokenized stocks</td></tr>
                <tr><td><code>/coins/list?include_platform=true</code></td><td>Matching stocks to their Solana mints</td></tr>
              </tbody>
            </table>
          </div>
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
            Closer to how a spot trader on Solana would use a strategy, and the method we used in Strategy DEX: a buy vote (above the trend average) buys the token and holds it,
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
