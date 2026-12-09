import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "SOL treasuries | Talons Compass",
  description: "Public companies holding SOL: cost, profit, mNAV and purchases. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
