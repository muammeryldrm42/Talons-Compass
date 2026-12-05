"use client";
import { useEffect, useState } from "react";
import { isWatched, toggleWatch, onWatchlistChange, WATCH_LIMIT } from "@/lib/watchlist";

// Star a token to follow it on the Watchlist page
export function StarButton({ mint, pool, symbol, name, size = "sm" }: { mint: string; pool: string; symbol: string; name: string; size?: "sm" | "lg" }) {
  const [on, setOn] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    const sync = () => setOn(isWatched(mint));
    sync();
    return onWatchlistChange(sync);
  }, [mint]);

  if (!mint) return null;

  const click = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation(); // rows open the token page on click
    const r = toggleWatch({ mint, pool, symbol, name });
    setOn(r.watched);
    setNote(r.full ? `The watchlist holds up to ${WATCH_LIMIT} tokens. Remove one first.` : r.error ? "This browser blocked saving the watchlist." : "");
    if (r.full || r.error) setTimeout(() => setNote(""), 3000);
  };

  return (
    <span className="star-wrap">
      <button
        className={`star ${on ? "star-on" : ""} ${size === "lg" ? "star-lg" : ""}`}
        onClick={click}
        aria-pressed={on}
        aria-label={on ? `Remove ${symbol} from watchlist` : `Add ${symbol} to watchlist`}
        title={on ? "Remove from watchlist" : "Add to watchlist"}
      >
        {on ? "★" : "☆"}{size === "lg" && <span className="star-label">{on ? "Watching" : "Watch"}</span>}
      </button>
      {note && <span className="star-note" role="status">{note}</span>}
    </span>
  );
}
