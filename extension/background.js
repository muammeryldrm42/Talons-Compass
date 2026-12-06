// Fetches reads for the content script and popup, with a short cache so a page
// full of the same cashtag sends one request.
const DEFAULT_API = "https://compass-dusky-tau.vercel.app";
const TTL = 3 * 60 * 1000;
const cache = new Map();   // key -> { at, data }
const inflight = new Map(); // key -> Promise
let active = 0;
const queue = [];

async function api() {
  const { apiBase } = await chrome.storage.sync.get({ apiBase: DEFAULT_API });
  return (apiBase || DEFAULT_API).replace(/\/+$/, "");
}

function limited(fn) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      active++;
      try { resolve(await fn()); } catch (e) { reject(e); } finally { active--; if (queue.length) queue.shift()(); }
    };
    if (active < 4) run(); else queue.push(run);
  });
}

async function getJson(path, key, ttl = TTL) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  if (inflight.has(key)) return inflight.get(key);
  const p = limited(async () => {
    const base = await api();
    const r = await fetch(base + path, { headers: { accept: "application/json" } });
    const d = await r.json().catch(() => null);
    if (!r.ok) throw new Error((d && d.error) || "request failed " + r.status);
    cache.set(key, { at: Date.now(), data: d });
    return d;
  }).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  (async () => {
    try {
      if (msg.t === "badge") {
        reply({ ok: true, data: await getJson("/api/badge?q=" + encodeURIComponent(msg.q), "b:" + msg.q) });
      } else if (msg.t === "detail") {
        const m = encodeURIComponent(msg.mint);
        const [info, smart] = await Promise.all([
          getJson("/api/tokeninfo?mint=" + m, "i:" + msg.mint, 15 * 60 * 1000).catch(() => null),
          getJson("/api/smart?mint=" + m, "s:" + msg.mint, 10 * 60 * 1000).catch(() => null),
        ]);
        reply({ ok: true, data: { info, smart } });
      } else if (msg.t === "daily") {
        reply({ ok: true, data: await getJson("/api/daily", "daily", 30 * 60 * 1000) });
      } else if (msg.t === "api") {
        reply({ ok: true, data: await api() });
      }
    } catch (e) {
      reply({ ok: false, error: String((e && e.message) || e) });
    }
  })();
  return true;
});
