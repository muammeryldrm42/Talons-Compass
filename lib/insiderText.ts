// Plain words for an insider status, shared by the page and the token box
export const STATUS_LABEL: Record<string, string> = { quiet: "Quiet", watch: "Moving between insiders", alert: "Supply leaving" };
export function amt(n: number) { return n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : n.toFixed(0); }
export function usd(n: number | null) { return n === null ? "" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : `$${n.toFixed(0)}`; }
export function summary(d: { status: string; leftPct: number; leftUsd: number | null; toExchangePct: number; internalMoves: number; quietDays: number | null; days: number }, symbol: string) {
  if (d.status === "alert") {
    const ex = d.toExchangePct > 0 ? `, ${d.toExchangePct.toFixed(2)}% of it to exchange wallets` : "";
    return `${symbol} insider wallets sent ${d.leftPct.toFixed(2)}% of total supply${d.leftUsd ? ` (${usd(d.leftUsd)})` : ""} out in the last ${d.days} days${ex}.`;
  }
  if (d.status === "watch") return d.leftPct > 0 ? `${symbol} insider wallets sent ${d.leftPct.toFixed(2)}% of supply out in the last ${d.days} days, under the ${1}% alert line.` : `${symbol} insider wallets moved tokens between themselves ${d.internalMoves} ${d.internalMoves === 1 ? "time" : "times"}; nothing left the insider set.`;
  return d.quietDays !== null ? `${symbol} insider wallets haven't moved any ${symbol} for ${d.quietDays} days.` : `${symbol} insider wallets haven't moved any ${symbol} in the last ${d.days} days.`;
}
