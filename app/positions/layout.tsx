import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Your positions | Talons Compass",
  description: "Alerts when a target or stop is hit, or a token starts to look like a rug. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
