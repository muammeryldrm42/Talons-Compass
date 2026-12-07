import { ImageResponse } from "next/og";
import { fromAddress } from "@/lib/badge";
import { readPool } from "@/lib/read";
import { WSOL_MINT } from "@/lib/cg";
import { OG_SIZE, C, logoData, Brand } from "@/lib/ogCard";

export const runtime = "nodejs";
export const revalidate = 600;
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Talons Compass read for a Solana token";

const LABEL: Record<string, string> = { bullish: "BUY", bearish: "SELL", neutral: "NEUTRAL" };
const COL: Record<string, string> = { bullish: C.buy, bearish: C.sell, neutral: C.neutral };
const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const price = (n: number) => (n >= 1 ? `$${n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 2 : 4 })}` : `$${n.toPrecision(3)}`);

function Fallback() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: C.bg, padding: 64 }}>
      <Brand />
      <div style={{ fontSize: 64, fontWeight: 800, color: C.ink, lineHeight: 1.1 }}>A Buy or Sell read for every Solana token</div>
      <div style={{ fontSize: 26, color: C.sub }}>276 strategies, four timeframes · Data by CoinGecko API</div>
    </div>, OG_SIZE);
}

export default async function Image({ params }: { params: { mint: string } }) {
  if (!ADDR.test(params.mint)) return Fallback();
  try {
    const pool = await fromAddress(params.mint);
    if (!pool || !pool.mint) return Fallback();
    const [read, logo] = await Promise.all([readPool(pool.address, pool.mint).catch(() => null), logoData(pool.image)]);
    const symbol = pool.mint === WSOL_MINT ? "SOL" : pool.symbol;
    const ov = read?.overall;
    const dir = ov?.tfAvailable ? ov.dir : null;
    const tfs = read?.timeframes || [];
    const up = pool.change24h >= 0;
    return new ImageResponse(
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: C.bg, padding: "56px 64px" }}>
        <Brand />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
            {logo ? <img src={logo} width={120} height={120} style={{ borderRadius: 60 }} /> : <div style={{ width: 120, height: 120, borderRadius: 60, background: C.rule, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 44, color: C.ink, fontWeight: 700 }}>{symbol.slice(0, 2)}</div>}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 84, fontWeight: 800, color: C.ink, lineHeight: 1 }}>{symbol.slice(0, 12)}</div>
              <div style={{ display: "flex", gap: 18, fontSize: 36, marginTop: 10 }}>
                <span style={{ color: C.ink }}>{price(pool.priceUsd)}</span>
                <span style={{ color: up ? C.buy : C.sell }}>{`${up ? "+" : ""}${pool.change24h.toFixed(1)}%`}</span>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 14 }}>
            <div style={{ display: "flex", padding: "14px 34px", borderRadius: 999, background: dir ? COL[dir] : C.rule, color: "#fff", fontSize: 52, fontWeight: 800 }}>
              {dir ? `${ov!.strong ? "STRONG " : ""}${LABEL[dir]}` : "TOO NEW"}
            </div>
            {dir && <div style={{ fontSize: 26, color: C.sub }}>{`Score ${ov!.score >= 0 ? "+" : ""}${ov!.score.toFixed(2)}`}</div>}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 12 }}>
            {["15m", "1h", "4h", "1d"].map((t) => {
              const x = tfs.find((y) => y.tf === t);
              const d = x?.ok ? x.dir : null;
              return <div key={t} style={{ display: "flex", padding: "10px 20px", borderRadius: 10, background: d ? COL[d] : C.rule, color: "#fff", fontSize: 26, fontWeight: 700 }}>{`${t} ${d ? LABEL[d] : "-"}`}</div>;
            })}
          </div>
          <div style={{ fontSize: 22, color: C.sub }}>276 strategies · Data by CoinGecko API</div>
        </div>
      </div>, OG_SIZE);
  } catch { return Fallback(); }
}
