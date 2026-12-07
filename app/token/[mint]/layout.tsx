import type { Metadata } from "next";
import { fromAddress } from "@/lib/badge";
import { WSOL_MINT } from "@/lib/cg";

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// Gives shared token links a title with the token's name; the image comes from opengraph-image
export async function generateMetadata({ params }: { params: { mint: string } }): Promise<Metadata> {
  if (!ADDR.test(params.mint)) return {};
  try {
    const p = await fromAddress(params.mint);
    if (!p?.mint) return {};
    const sym = p.mint === WSOL_MINT ? "SOL" : p.symbol;
    const title = `${sym}: Compass read | Talons Compass`;
    const description = `Buy or sell read for ${sym} on four timeframes from 276 strategies, with safety checks and smart money. Data by CoinGecko API.`;
    return { title, description, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
  } catch { return {}; }
}

export default function TokenLayout({ children }: { children: React.ReactNode }) {
  return children;
}
