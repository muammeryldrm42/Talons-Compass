import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Narratives | Talons Compass",
  description: "Which stories Solana trades today, from AI to cats, dogs and politics. Data by CoinGecko API.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
