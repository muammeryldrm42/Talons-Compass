// Meme machine: today's Solana market turned into shareable memes.
// Every number comes from the other Compass APIs at the moment the memes are made.
// Templates are our own typographic designs; captions are jokes about the data, never advice.
import { CROWDED_LONG, CROWDED_SHORT } from "@/lib/futuresNote";

const WSOL = "So11111111111111111111111111111111111111112";

export type Tone = "buy" | "sell" | "neutral" | "ink";
export interface Side { label: string; big: string; sub?: string; tone: Tone }
export type Meme =
  | { id: string; template: "nobody"; captions: { a: string; b: string; c: string }[]; stat: string; tweet: string; link: string }
  | { id: string; template: "versus"; captions: { title: string }[]; left: Side; right: Side; tweet: string; link: string }
  | { id: string; template: "bignum"; captions: { top: string; bottom: string }[]; big: string; tone: Tone; tweet: string; link: string }
  | { id: string; template: "expect"; captions: { top: string }[]; symbol: string; closes: number[]; change: number; tweet: string; link: string }
  | { id: string; template: "stack"; captions: { title: string }[]; rows: Side[]; tweet: string; link: string }
  | { id: string; template: "tier"; captions: { title: string }[]; tiers: { tier: string; items: string[] }[]; tweet: string; link: string };

async function get(origin: string, path: string): Promise<any | null> {
  try {
    const r = await fetch(`${origin}${path}`, { headers: { accept: "application/json" }, cache: "no-store" });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

const pct = (n: number, d = 1) => `${n >= 0 ? "+" : ""}${n.toFixed(Math.abs(n) >= 100 ? 0 : d)}%`;
const usd = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1e9 ? `$${(a / 1e9).toFixed(1)}B` : a >= 1e6 ? `$${(a / 1e6).toFixed(0)}M` : a >= 1e3 ? `$${(a / 1e3).toFixed(0)}K` : `$${a.toFixed(0)}`;
  return n < 0 ? `-${s}` : s;
};
const price = (p: number) => (p >= 1 ? `$${p.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : p >= 0.01 ? `$${p.toFixed(4)}` : `$${p.toPrecision(3)}`);
const word = (d: string | null | undefined) => (d === "bullish" ? "Buy" : d === "bearish" ? "Sell" : "Neutral");
const tone = (d: string | null | undefined): Tone => (d === "bullish" ? "buy" : d === "bearish" ? "sell" : "neutral");
const n0 = (n: number) => Math.round(n).toLocaleString("en-US");

export async function buildMemes(origin: string) {
  const [daily, lp, fut, searched, ath, hg, solU] = await Promise.all([
    get(origin, "/api/daily"),
    get(origin, "/api/launchpads"),
    get(origin, "/api/futures"),
    get(origin, "/api/searched"),
    get(origin, "/api/ath"),
    get(origin, "/api/holders-growth"),
    get(origin, `/api/universe?mint=${WSOL}`),
  ]);
  const badge = (mint: string) => get(origin, `/api/badge?q=${mint}`);
  const site = origin;

  // 1. Launchpads: how many tokens a day, and how few survive
  const m1 = async (): Promise<Meme | null> => {
    const pads = (lp?.launchpads || []) as any[];
    // Without the live feed some launchpads have no pace and the total would be far too low
    if (pads.length && lp?.paceLive !== false) {
      const perDay = pads.reduce((a, p) => a + (p.perHour || 0), 0) * 24;
      const sample = pads.reduce((a, p) => a + (p.life?.sample || 0), 0);
      const alive = pads.reduce((a, p) => a + (p.life?.alive || 0), 0);
      if (perDay >= 10) {
        const surv = sample ? `${alive} of ${sample} launches from yesterday are still trading` : `${pads.length} launchpads counted`;
        return ({
          id: "launchpads", template: "nobody",
          captions: [
            { a: "Nobody:", b: "Solana launchpads, today:", c: `about ${n0(perDay)} new tokens` },
            { a: "Me: there are too many tokens already", b: "Solana launchpads:", c: `${n0(perDay / 24)} more every hour` },
            { a: "Nobody:", b: "Absolutely nobody:", c: `${n0(perDay)} new Solana tokens a day` },
          ],
          stat: `${surv}. Pace counted on Pump.fun, LetsBonk, StonkFun, Bags.fm, Meteora DBC and Moonshot.`,
          tweet: `Solana launchpads are on pace for about ${n0(perDay)} new tokens today. ${surv}.`,
          link: `${site}/launchpads`,
        });
      }
    }
    return null;
  };

  // 2. Futures crowd against the chart
  const m2 = async (): Promise<Meme | null> => {
    const crowded = ((fut?.tokens || []) as any[])
      .filter((f) => f.mint && f.funding !== null && (f.funding >= CROWDED_LONG || f.funding <= CROWDED_SHORT))
      .sort((a, b) => (b.openInterest || 0) - (a.openInterest || 0))
      .slice(0, 4);
    const reads = await Promise.all(crowded.map((f) => badge(f.mint)));
    for (const [i, f] of crowded.entries()) {
      const b = reads[i];
      const d = b?.read?.dir;
      const long = f.funding >= CROWDED_LONG;
      if ((long && d === "bearish") || (!long && d === "bullish")) {
        return ({
          id: "crowd", template: "versus",
          captions: [{ title: `$${f.symbol} right now` }, { title: "Pick a side" }, { title: `Leverage vs the chart on $${f.symbol}` }],
          left: { label: "Futures traders", big: long ? "Long" : "Short", sub: `funding ${f.funding >= 0 ? "+" : ""}${f.funding.toFixed(3)}%`, tone: long ? "buy" : "sell" },
          right: { label: "276 strategies", big: word(d), sub: `score ${b.read.score >= 0 ? "+" : ""}${b.read.score.toFixed(2)}`, tone: tone(d) },
          tweet: `$${f.symbol}: futures traders are crowded ${long ? "long" : "short"} (funding ${f.funding.toFixed(3)}%), while 276 strategies read the chart ${word(d)}.`,
          link: `${site}/token/${f.mint}`,
        });
      }
    }
    return null;
  };

  // 3. Top gainer the strategies don't believe
  const m3 = async (): Promise<Meme | null> => {
    const gainers = (daily?.gainers || []) as any[];
    const doubted = gainers.find((g) => g.dir === "bearish" && g.change >= 15) || gainers.find((g) => g.dir === "neutral" && g.change >= 30);
    if (doubted) {
      return ({
        id: "gainer", template: "versus",
        captions: [{ title: `$${doubted.symbol} today` }, { title: "The chart has trust issues" }, { title: "Two views of one pump" }],
        left: { label: "Last 24 hours", big: pct(doubted.change, 0), sub: "price", tone: "buy" },
        right: { label: "276 strategies", big: word(doubted.dir), sub: "overall read", tone: tone(doubted.dir) },
        tweet: `$${doubted.symbol} is up ${pct(doubted.change, 0)} in 24 hours, and the Compass read is still ${word(doubted.dir)}.`,
        link: `${site}/token/${doubted.mint}`,
      });
    }
    return null;
  };

  // 4. Most searched while the chart says Sell
  const m4 = async (): Promise<Meme | null> => {
    const se = ((searched?.tokens || []) as any[]).slice(0, 4);
    const reads = await Promise.all(se.map((t) => badge(t.mint)));
    for (const [i, t] of se.entries()) {
      const b = reads[i];
      if (b?.read?.dir === "bearish") {
        return ({
          id: "searched", template: "versus",
          captions: [{ title: `Everyone is looking at $${t.symbol}` }, { title: "Attention vs the chart" }, { title: `$${t.symbol}, explained` }],
          left: { label: "CoinGecko searches", big: `#${t.searchRank}`, sub: "most searched", tone: "ink" },
          right: { label: "276 strategies", big: "Sell", sub: `score ${b.read.score.toFixed(2)}`, tone: "sell" },
          tweet: `$${t.symbol} is #${t.searchRank} on CoinGecko's most searched list, and 276 strategies read its chart Sell.`,
          link: `${site}/token/${t.mint}`,
        });
      }
    }
    return null;
  };

  // 5. Expectation vs reality: the biggest loser's real chart
  const m5 = async (): Promise<Meme | null> => {
    const loser = (daily?.losers || [])[0];
    if (loser && loser.change <= -8) {
      const b = await badge(loser.mint);
      if (b?.pool) {
        const c = await get(origin, `/api/candles?pool=${b.pool}&mint=${loser.mint}&tf=1h`);
        // The last 24 hourly closes; the change printed is the change of the line that is drawn
        const closes = ((c?.candles || []) as any[]).slice(-25).map((x) => x.close).filter((x) => x > 0);
        const drawn = closes.length >= 13 ? (closes[closes.length - 1] / closes[0] - 1) * 100 : 0;
        if (closes.length >= 13 && drawn <= -8) {
          return ({
            id: "expect", template: "expect",
            captions: [{ top: `Me buying $${loser.symbol} yesterday` }, { top: `$${loser.symbol} holders, the last 36 hours` }, { top: "Buy the dip, they said" }],
            symbol: loser.symbol, closes, change: loser.change,
            tweet: `$${loser.symbol}: expectation vs reality. ${pct(loser.change, 0)} in 24 hours, the biggest drop among Solana tokens today.`,
            link: `${site}/token/${loser.mint}`,
          });
        }
      }
    }
    return null;
  };

  // 6. All-time high: how far back
  const m6 = async (): Promise<Meme | null> => {
    const far = ((ath?.tokens || []) as any[]).filter((t) => t.toAth && t.toAth >= 150).sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0))[0];
    if (far) {
      const times = far.toAth / 100 + 1;
      const since = far.athDate ? new Date(far.athDate).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }) : null;
      return ({
        id: "ath", template: "bignum",
        captions: [
          { top: `What $${far.symbol} needs to see its all-time high again`, bottom: since ? `Holders from ${since}: still here` : "Holders from the top: still here" },
          { top: `$${far.symbol} to the all-time high`, bottom: "Just a small move" },
          { top: `Getting back to the $${far.symbol} top`, bottom: `${price(far.price)} now, ${price(far.ath)} then` },
        ],
        big: `${times >= 10 ? times.toFixed(0) : times.toFixed(1)}x`, tone: "sell",
        tweet: `$${far.symbol} needs a ${times.toFixed(1)}x to get back to its all-time high of ${price(far.ath)}${since ? ` from ${since}` : ""}.`,
        link: `${site}/ath`,
      });
    }
    return null;
  };

  // 7. Stablecoin flows this week
  const m7 = async (): Promise<Meme | null> => {
    const st = daily?.stables;
    if (st && Math.abs(st.d7) >= 20e6) {
      const inflow = st.d7 > 0;
      return ({
        id: "stables", template: "bignum",
        captions: inflow
          ? [{ top: "Stablecoins that came into Solana this week", bottom: "Someone is getting ready" }, { top: "New dollars on Solana, 7 days", bottom: "Dry powder" }]
          : [{ top: "Stablecoins that left Solana this week", bottom: "Someone took profits" }, { top: "Dollars leaving Solana, 7 days", bottom: "Exit, stage left" }],
        big: `${inflow ? "+" : "-"}${usd(Math.abs(st.d7))}`, tone: inflow ? "buy" : "sell",
        tweet: `${usd(Math.abs(st.d7))} of stablecoins ${inflow ? "came into" : "left"} Solana this week. ${usd(st.onSolana)} on Solana in total.`,
        link: `${site}/stablecoins`,
      });
    }
    return null;
  };

  // 8. Holders up while the price is down
  const m8 = async (): Promise<Meme | null> => {
    const dip = ((hg?.tokens || []) as any[])
      .filter((t) => (t.change24hHolders ?? 0) > 0 && (t.change24h ?? 0) <= -5)
      .sort((a, b) => (b.change24hHolders || 0) - (a.change24hHolders || 0))[0];
    if (dip) {
      return ({
        id: "holders", template: "stack",
        captions: [{ title: `$${dip.symbol}, last 24 hours` }, { title: "Price goes down, holders go up" }, { title: "Buying the dip, live" }],
        rows: [
          { label: "Price", big: pct(dip.change24h, 1), tone: "sell" },
          { label: "Holders", big: `+${n0(dip.change24hHolders)}`, sub: `${n0(dip.holders)} in total`, tone: "buy" },
        ],
        tweet: `$${dip.symbol} is ${pct(dip.change24h, 1)} in 24 hours, and it gained ${n0(dip.change24hHolders)} holders.`,
        link: `${site}/holders`,
      });
    }
    return null;
  };

  // 9. SOL and its flip price
  const m9 = async (): Promise<Meme | null> => {
    const solPool = solU?.tokens?.[0]?.address;
    if (solPool) {
      const fl = await get(origin, `/api/flip?pool=${solPool}&mint=${WSOL}`);
      const o = fl?.overall;
      const lvl = o?.ok ? (o.dir === "bearish" ? o.up : o.down) : null;
      if (o?.ok && lvl) {
        return ({
          id: "solflip", template: "stack",
          captions: [{ title: "Me refreshing the SOL chart every 5 minutes" }, { title: "How close SOL is to changing Compass's mind" }, { title: "SOL, one move away" }],
          rows: [
            { label: "SOL now", big: word(o.dir), sub: price(o.price), tone: tone(o.dir) },
            { label: `Turns ${word(lvl.to)} at`, big: price(lvl.price), sub: `${pct(lvl.pct, 2)} from here`, tone: tone(lvl.to) },
          ],
          tweet: `SOL reads ${word(o.dir)} on Compass. At ${price(lvl.price)} (${pct(lvl.pct, 2)}) the read turns ${word(lvl.to)}.`,
          link: `${site}/token/${WSOL}`,
        });
      }
    }
    return null;
  };

  // 10. Sector tier list
  const m10 = async (): Promise<Meme | null> => {
    const sec = (daily?.sectors || []) as any[];
    if (sec.length >= 3) {
      const tierOf = (s: number) => (s >= 0.3 ? "S" : s >= 0.15 ? "A" : s > -0.15 ? "B" : s > -0.3 ? "C" : "F");
      const tiers = ["S", "A", "B", "C", "F"].map((tier) => ({ tier, items: sec.filter((s) => tierOf(s.avg) === tier).map((s) => s.label) }));
      return ({
        id: "tiers", template: "tier",
        captions: [{ title: "Solana sectors, ranked by 276 strategies" }, { title: "Today's Solana tier list" }, { title: "Where the strategies would sit today" }],
        tiers,
        tweet: `Today's Solana sector tier list by 276 strategies: ${tiers.filter((t) => t.items.length).map((t) => `${t.tier}: ${t.items.join(", ")}`).join(". ")}.`,
        link: `${site}/sectors`,
      });
    }
    return null;
  };

  // 11. Companies holding SOL
  const m11 = async (): Promise<Meme | null> => {
    const tr = daily?.treasuries;
    if (tr && tr.knownPnlPct !== null && tr.knownCount) {
      return ({
        id: "treasury", template: "versus",
        captions: [{ title: "Public companies and SOL" }, { title: "The corporate SOL strategy" }],
        left: { label: `${tr.companies} companies hold`, big: `${(tr.sol / 1e6).toFixed(1)}M SOL`, sub: usd(tr.valueUsd), tone: "ink" },
        right: { label: `The ${tr.knownCount} that shared their cost`, big: pct(tr.knownPnlPct, 0), sub: tr.knownPnlPct < 0 ? "underwater" : "in profit", tone: tr.knownPnlPct < 0 ? "sell" : "buy" },
        tweet: `${tr.companies} public companies hold ${(tr.sol / 1e6).toFixed(1)}M SOL. The ${tr.knownCount} that shared their cost are ${tr.knownPnlPct < 0 ? "down" : "up"} ${Math.abs(Math.round(tr.knownPnlPct))}%.`,
        link: `${site}/treasuries`,
      });
    }
    return null;
  };

  // Every meme is worked out at the same time; the order stays as listed
  const memes = (await Promise.all([m1().catch(() => null), m2().catch(() => null), m3().catch(() => null), m4().catch(() => null), m5().catch(() => null), m6().catch(() => null), m7().catch(() => null), m8().catch(() => null), m9().catch(() => null), m10().catch(() => null), m11().catch(() => null)])).filter((m): m is Meme => !!m);
  return { memes, at: new Date().toISOString() };
}
