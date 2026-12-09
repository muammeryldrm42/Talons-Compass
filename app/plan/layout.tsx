import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Position planner | Talons Compass",
  description: "Take-profit and stop levels from the chart, and a position size from your risk. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
