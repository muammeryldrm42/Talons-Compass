// Shared pieces for the link preview images
export const OG_SIZE = { width: 1200, height: 630 };
export const C = { bg: "#142a3e", ink: "#e8edf1", sub: "#9fb0c0", brass: "#d4a54e", buy: "#3fbf93", sell: "#f0697c", neutral: "#8a99a8", rule: "#2c4258" };

// A token logo as a data URL; satori only draws PNG, JPEG and GIF
export async function logoData(url: string | null): Promise<string | null> {
  if (!url || !/^https:\/\//.test(url)) return null;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch(url, { signal: ctl.signal });
    clearTimeout(t);
    const type = r.headers.get("content-type") || "";
    if (!r.ok || !/image\/(png|jpe?g|gif)/.test(type)) return null;
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > 600_000) return null;
    return `data:${type.split(";")[0]};base64,${b.toString("base64")}`;
  } catch { return null; }
}

export function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{ width: 34, height: 34, borderRadius: 17, border: `3px solid ${C.brass}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 8, height: 8, borderRadius: 4, background: C.brass }} />
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color: C.ink }}>Talons Compass</div>
    </div>
  );
}
