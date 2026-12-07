// A tiny line of holder counts; color follows direction, the number beside it says how much
export function Spark({ values, up, label }: { values: number[]; up: boolean; label: string }) {
  if (values.length < 2) return null;
  const w = 90, h = 26, min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 2 - ((v - min) / span) * (h - 4)}`).join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="spark">
      <polyline points={pts} fill="none" stroke={up ? "var(--buy)" : "var(--sell)"} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
