import { ImageResponse } from "next/og";
import { OG_SIZE, C, Brand } from "@/lib/ogCard";

export const runtime = "nodejs";
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Talons Compass: a Buy or Sell read for every Solana token";

export default function Image() {
  const chips = [[C.buy, "Buy"], [C.neutral, "Neutral"], [C.sell, "Sell"]] as const;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: C.bg, padding: 64 }}>
      <Brand />
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ fontSize: 70, fontWeight: 800, color: C.ink, lineHeight: 1.05 }}>A Buy or Sell read for every Solana token</div>
        <div style={{ fontSize: 30, color: C.sub }}>276 strategies vote on four timeframes. Safety checks, smart money, live launches.</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 14 }}>
          {chips.map(([c, l]) => <div key={l} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 22px", borderRadius: 999, background: C.rule, color: C.ink, fontSize: 26, fontWeight: 700 }}><div style={{ width: 16, height: 16, borderRadius: 8, background: c }} /><span>{l}</span></div>)}
        </div>
        <div style={{ fontSize: 22, color: C.sub }}>Data by CoinGecko API</div>
      </div>
    </div>, OG_SIZE);
}
