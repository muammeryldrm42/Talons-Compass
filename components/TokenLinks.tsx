"use client";
import { useEffect, useState } from "react";
import { loadTokenInfo } from "@/lib/tokenInfoClient";

// The token's official links (website, X, Telegram, Discord) from CoinGecko's onchain token info,
// shown beside the mint and pool. Nothing is shown when CoinGecko has none
export function TokenLinks({ mint }: { mint: string }) {
  const [links, setLinks] = useState<{ label: string; url: string }[]>([]);
  useEffect(() => {
    let alive = true;
    setLinks([]);
    loadTokenInfo(mint)
      .then(({ ok, data }) => { if (alive && ok && data?.available && Array.isArray(data.links)) setLinks(data.links); })
      .catch(() => {});
    return () => { alive = false; };
  }, [mint]);
  if (!links.length) return null;
  return (
    <div>
      <dt>Links</dt>
      <dd className="tok-links">
        {links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="btn">{l.label}</a>)}
      </dd>
    </div>
  );
}
