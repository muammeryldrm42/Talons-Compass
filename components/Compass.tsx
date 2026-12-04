// Compass needle: north = Buy, south = Sell, east = Neutral.
// score -1..1 maps to 180deg..0deg of rotation.
export function needleAngle(score: number) {
  const s = Math.max(-1, Math.min(1, score));
  return (1 - s) * 90;
}

export function CompassDial({ score, active }: { score: number; active: boolean }) {
  const angle = active ? needleAngle(score) : 90;
  const ticks = Array.from({ length: 36 }, (_, i) => i * 10);
  return (
    <svg className="compass-lg" viewBox="0 0 200 200" role="img" aria-label={active ? `Market needle at ${score.toFixed(2)}` : "Market needle waiting for data"}>
      <circle cx="100" cy="100" r="96" style={{ fill: "var(--sheet)", stroke: "var(--rule)" }} strokeWidth="2" />
      <circle cx="100" cy="100" r="78" fill="none" style={{ stroke: "var(--rule)" }} strokeWidth="1" />
      {ticks.map((t) => {
        const major = t % 90 === 0;
        const r1 = major ? 80 : 86;
        const rad = (t * Math.PI) / 180;
        return (
          <line key={t} x1={100 + Math.sin(rad) * r1} y1={100 - Math.cos(rad) * r1} x2={100 + Math.sin(rad) * 94} y2={100 - Math.cos(rad) * 94}
            style={{ stroke: major ? "var(--ink)" : "var(--ink-3)" }} strokeWidth={major ? 2 : 1} />
        );
      })}
      <text x="100" y="40" textAnchor="middle" fontFamily="Bricolage Grotesque, sans-serif" fontWeight="800" fontSize="15" style={{ fill: "var(--buy)" }}>BUY</text>
      <text x="100" y="172" textAnchor="middle" fontFamily="Bricolage Grotesque, sans-serif" fontWeight="800" fontSize="15" style={{ fill: "var(--sell)" }}>SELL</text>
      <text x="158" y="122" textAnchor="middle" fontFamily="IBM Plex Sans, sans-serif" fontSize="10" style={{ fill: "var(--ink-3)" }}>neutral</text>
      <g className="needle" style={{ transform: `rotate(${angle}deg)` }}>
        <polygon points="100,30 108,100 92,100" style={{ fill: active ? "var(--ink)" : "var(--ink-3)" }} />
        <polygon points="100,170 108,100 92,100" style={{ fill: "var(--brass)" }} opacity="0.55" />
      </g>
      <circle cx="100" cy="100" r="7" style={{ fill: "var(--brass)", stroke: "var(--sheet)" }} strokeWidth="2" />
    </svg>
  );
}

export function MiniNeedle({ score, color }: { score: number; color: string }) {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
      <circle cx="13" cy="13" r="12" fill="none" style={{ stroke: "var(--rule)" }} />
      <g style={{ transform: `rotate(${needleAngle(score)}deg)`, transformOrigin: "13px 13px" }}>
        <polygon points="13,3 16,13 10,13" fill={color} />
        <polygon points="13,23 16,13 10,13" style={{ fill: "var(--rule)" }} />
      </g>
    </svg>
  );
}
