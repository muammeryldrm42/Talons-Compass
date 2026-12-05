// Watchlist kept in the browser (localStorage). No account, nothing sent to a server.
// Components stay in sync through a window event, other tabs through the storage event.
export interface WatchItem { mint: string; pool: string; symbol: string; name: string; addedAt: number }

const KEY = "tc-watchlist";
const EVENT = "tc-watchlist-change";
export const WATCH_LIMIT = 30;

export function getWatchlist(): WatchItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x) => x && typeof x.mint === "string") : [];
  } catch {
    return [];
  }
}

function save(list: WatchItem[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(EVENT));
    return true;
  } catch {
    return false;
  }
}

export const isWatched = (mint: string) => getWatchlist().some((x) => x.mint === mint);

// Returns the new state: true if the token is now watched
export function toggleWatch(item: Omit<WatchItem, "addedAt">): { watched: boolean; full?: boolean; error?: boolean } {
  const list = getWatchlist();
  if (list.some((x) => x.mint === item.mint)) {
    return save(list.filter((x) => x.mint !== item.mint)) ? { watched: false } : { watched: true, error: true };
  }
  if (list.length >= WATCH_LIMIT) return { watched: false, full: true };
  return save([{ ...item, addedAt: Date.now() }, ...list]) ? { watched: true } : { watched: false, error: true };
}

export function removeWatch(mint: string) {
  save(getWatchlist().filter((x) => x.mint !== mint));
}

export function onWatchlistChange(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", onStorage); };
}
