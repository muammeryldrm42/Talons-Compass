import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Insider wallets | Talons Compass",
  description: "What team, treasury and investor wallets did with their supply in the last 30 days. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
