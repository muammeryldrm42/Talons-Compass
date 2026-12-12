import { capOf, fmtUsd } from "@/lib/format";

// Market cap in lists. When CoinGecko has no circulating supply, the fully diluted value is shown and tagged FDV
export function CapValue({ t }: { t: { priceUsd: number; marketCap?: number | null; fdv?: number | null } }) {
  const c = capOf(t);
  if (!c) return <span className="faint">-</span>;
  return (
    <span title={c.short === "FDV" ? "Fully diluted value: price times total supply. CoinGecko has no circulating supply for this token." : "Market cap: price times circulating supply"}>
      {fmtUsd(c.value)}{c.short === "FDV" && <span className="faint cap-tag"> FDV</span>}
    </span>
  );
}
