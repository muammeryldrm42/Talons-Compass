// What leverage and the chart say together, in a few words. Shared by the futures
// page and the token page box.
export const CROWDED_LONG = 0.02;
export const CROWDED_SHORT = -0.01;
export const OI_SURGE = 25;

export function futuresNote(f: { funding: number | null; oiChange24h: number | null }, read: string | null): { text: string; risk: "long" | "short" | null } | null {
  const fr = f.funding;
  if (fr !== null && fr >= CROWDED_LONG && read === "bearish") return { text: "Crowded long while the chart reads Sell: longs are exposed to a flush.", risk: "long" };
  if (fr !== null && fr <= CROWDED_SHORT && read === "bullish") return { text: "Crowded short while the chart reads Buy: shorts are exposed to a squeeze.", risk: "short" };
  if (f.oiChange24h !== null && f.oiChange24h >= OI_SURGE) return { text: `Leverage is piling in: open interest up ${f.oiChange24h.toFixed(0)}% in 24 hours.`, risk: null };
  if (fr !== null && fr >= CROWDED_LONG) return { text: "Longs are paying high funding.", risk: null };
  if (fr !== null && fr <= CROWDED_SHORT) return { text: "Shorts are paying funding.", risk: null };
  return null;
}
export const fundingTxt = (f: number | null) => (f === null ? "-" : `${f >= 0 ? "+" : ""}${f.toFixed(4)}%`);
