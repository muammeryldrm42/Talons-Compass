import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Tabs } from "@/components/Tabs";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ToolsMenu } from "@/components/ToolsMenu";
import { Ticker } from "@/components/Ticker";
import Script from "next/script";

const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://compass-dusky-tau.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Talons Compass | Buy or sell read for every Solana token",
  description: "270+ trading strategies vote Buy or Sell on Solana tokens and tokenized stocks. Powered by CoinGecko API.",
  openGraph: { siteName: "Talons Compass", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 5 };

const CgLink = () => <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a>;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Sets the theme before the first paint so the page never flashes the wrong colors */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("tc-theme");if(!t)t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}` }} />
      </head>
      <body>
        <Ticker />
        <header className="top">
          <div className="wrap top-inner">
            <div className="top-left">
              <a className="brand" href="/">
                <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
                  <circle cx="11" cy="11" r="10" fill="none" style={{ stroke: "var(--ink)" }} strokeWidth="1.6" />
                  <polygon points="11,3 13.5,11 8.5,11" style={{ fill: "var(--ink)" }} />
                  <polygon points="11,19 13.5,11 8.5,11" style={{ fill: "var(--brass)" }} />
                </svg>
                Talons <small>Compass</small>
              </a>
              <Tabs />
            </div>
            <div className="top-right">
              <div className="attr attr-top">Data by <CgLink /></div>
              <ToolsMenu />
              <ThemeToggle />
            </div>
          </div>
        </header>
        <main className="wrap">{children}</main>
        <Script src="https://plugin.jup.ag/plugin-v1.js" strategy="afterInteractive" data-preload />
        <footer className="wrap foot">
          <span className="attr">Data by <CgLink /></span>
          <span className="attr">Charts by <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView Lightweight Charts</a>. Solana onchain data. Not financial advice.</span>
          <span className="attr"><a href="/extension">Browser extension</a> · <a href="/privacy">Privacy</a></span>
        </footer>
      </body>
    </html>
  );
}
