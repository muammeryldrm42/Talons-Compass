import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Compass Everywhere, the browser extension | Talons Compass",
  description: "See the Compass read, safety check and smart money on any Solana token where you already see it: X, Telegram Web, Discord, Reddit, DexScreener, GeckoTerminal, CoinGecko, Birdeye and Solscan.",
};

const SITES = ["X (Twitter)", "DexScreener", "Birdeye", "Solscan", "GeckoTerminal", "CoinGecko", "Telegram Web", "Discord", "Reddit"];

export default function ExtensionPage() {
  return (
    <>
      <section className="tr-head">
        <h1>The Compass read, next to every Solana token you see</h1>
        <p>
          Compass Everywhere puts a small colored compass mark after every $CASHTAG and Solana token address on X, DexScreener, Birdeye, Solscan,
          GeckoTerminal, Telegram Web and more. Green means Buy, red means Sell, grey means Neutral. Hover the mark for the full card: price,
          the read on 4 timeframes, a plain-language summary, the safety check, what the most profitable wallets are doing, and one click to
          open it in Compass or buy on Jupiter.
        </p>
        <div className="ext-cta">
          <a className="btn btn-ink" href="https://chromewebstore.google.com/detail/ogclggbjbdajhmgjlbpddheapignamci" target="_blank" rel="noopener noreferrer">Add to Chrome</a>
          <span className="faint">From the Chrome Web Store. Works in Chrome, Brave, Edge and Arc. Free, no account.</span>
        </div>
      </section>

      <section className="ext-grid">
        <div className="ext-panel">
          <h2>Install in a minute</h2>
          <ol className="ext-steps">
            <li>Open <a href="https://chromewebstore.google.com/detail/ogclggbjbdajhmgjlbpddheapignamci" target="_blank" rel="noopener noreferrer">Talons Compass on the Chrome Web Store</a>.</li>
            <li>Click <b>Add to Chrome</b>, then <b>Add extension</b>.</li>
            <li>Pin Talons Compass from the puzzle icon, then open any $WIF or $BONK post on X.</li>
          </ol>
          <p className="faint">Updates install themselves. On Edge, allow extensions from other stores when it asks.</p>
        </div>
        <div className="ext-panel">
          <h2>What you get</h2>
          <ul className="ext-list">
            <li><b>A compass mark on cashtags and addresses.</b> In any case, like $WIF or $wif, and on shortened addresses that link to a token page. Only real Solana-native tokens get one. Look-alike tickers on other chains and scam copies are skipped.</li>
            <li><b>A card on hover.</b> The read on 15m, 1h, 4h and 1d, the summary, GeckoTerminal score, mint and freeze authority, real top 10 wallets and smart money.</li>
            <li><b>A pill on token pages.</b> On DexScreener, Birdeye, Solscan, GeckoTerminal and CoinGecko coin pages a corner pill shows the read for the token you are looking at, and a mark sits next to the token's name and its shortened address. Drag it anywhere; it stays out of the way of other extensions.</li>
            <li><b>Toolbar button.</b> Search any token, see today&apos;s Compass Daily headline, and turn the marks off for the site you are on.</li>
          </ul>
        </div>
        <div className="ext-panel">
          <h2>Works on</h2>
          <ul className="ext-sites">{SITES.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
        <div className="ext-panel">
          <h2>Private by design</h2>
          <p>
            The extension reads the page in your browser and only sends the token symbols and addresses it finds to Compass. No page text, no
            history, no wallet, no tracking. Every number comes from the CoinGecko API through the same engine as this site.{" "}
            <Link href="/privacy">Privacy policy</Link>
          </p>
        </div>
      </section>
    </>
  );
}
