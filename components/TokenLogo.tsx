"use client";
import { useState } from "react";

// Token logo from CoinGecko. Falls back to the first letter when there is no
// logo or the image fails to load.
export function TokenLogo({ src, symbol, size = 28 }: { src?: string | null; symbol: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  const letter = (symbol || "?").replace(/^\$/, "").charAt(0).toUpperCase() || "?";
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (!src || broken) return <span className="tlogo tlogo-empty" style={style} aria-hidden="true">{letter}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="tlogo" src={src} alt="" width={size} height={size} style={style} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
}
