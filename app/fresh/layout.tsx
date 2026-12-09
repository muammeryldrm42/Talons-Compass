import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Fresh and safe | Talons Compass",
  description: "Solana tokens launched in the last 24 hours, safety checked, read once they have history. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
