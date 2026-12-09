import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Launchpads | Talons Compass",
  description: "Pump.fun, LetsBonk, Meteora DBC and Boop.fun compared: launch pace, volume and survival. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
