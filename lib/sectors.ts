// Sectors for the sector compass: CoinGecko categories that trade on Solana.
export interface Sector { id: string; label: string; category: string; blurb: string }

export const SECTORS: Sector[] = [
  { id: "memes", label: "Memes", category: "solana-meme-coins", blurb: "Solana meme coins by market cap" },
  { id: "ai", label: "AI agents", category: "ai-agents", blurb: "AI agent tokens that trade on Solana" },
  { id: "depin", label: "DePIN", category: "depin", blurb: "Physical infrastructure networks on Solana" },
  { id: "defi", label: "DeFi", category: "decentralized-finance-defi", blurb: "DeFi tokens with active Solana pools" },
  { id: "stocks", label: "Stocks", category: "xstocks-ecosystem", blurb: "Tokenized stocks (xStocks)" },
];

export const SECTOR_SIZE = 8;
