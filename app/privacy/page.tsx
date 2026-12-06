import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy | Talons Compass", description: "What Talons Compass and the Compass Everywhere extension collect: almost nothing." };

export default function PrivacyPage() {
  return (
    <section className="tr-head privacy">
      <h1>Privacy</h1>
      <p className="faint">Last updated December 6, 2026. Applies to Talons Compass on this site and the Compass Everywhere browser extension.</p>

      <h2>The short version</h2>
      <p>We don&apos;t have accounts, we don&apos;t sell data, we don&apos;t run ads or trackers, and we don&apos;t store anything about you on a server.</p>

      <h2>What the extension sends</h2>
      <p>
        The extension looks for $CASHTAGS and Solana token or pool addresses in the pages you open on the sites it lists. When one is on
        screen, it sends that symbol or address, and nothing else, to the Compass API at compass-dusky-tau.vercel.app to get the read. It
        never sends page text, URLs you visit, your browsing history, cookies, wallet addresses you own, or anything you type.
      </p>

      <h2>What the extension stores</h2>
      <p>
        Your settings (which kinds of tokens to mark, sites you turned it off on, and the server address) are saved with Chrome&apos;s storage
        on your device and synced by Chrome if you use Chrome sync. Reads are cached in memory for a few minutes and dropped when the browser
        closes them.
      </p>

      <h2>What the site stores</h2>
      <p>Your watchlist and alerts live in your own browser&apos;s local storage. Clearing your site data removes them.</p>

      <h2>Third parties</h2>
      <p>
        Market data comes from the CoinGecko API, which our server calls. Your browser does not talk to CoinGecko directly, except to load
        token logos. Our hosting provider, Vercel, keeps standard request logs (such as IP address and time) for operating the service.
        Buttons that open Jupiter, X or other sites take you to those sites, which have their own policies.
      </p>

      <h2>Contact</h2>
      <p>Questions: open an issue at github.com/muammeryldrm42/talons-compass.</p>
    </section>
  );
}
