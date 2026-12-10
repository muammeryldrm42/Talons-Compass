// Fetches reads for the content script and popup, with a short cache so a page
// full of the same cashtag sends one request.
const DEFAULT_API = "https://talons-compass.vercel.app";
const TTL = 3 * 60 * 1000;
const cache = new Map();   // key -> { at, data }
const inflight = new Map(); // key -> Promise
let active = 0;
const queue = [];

// Only https servers, or http on this computer for development; anything else falls back to the default
function safeBase(u) {
  try {
    const x = new URL(String(u));
    const local = x.protocol === "http:" && (x.hostname === "localhost" || x.hostname === "127.0.0.1");
    if (x.protocol !== "https:" && !local) return null;
    return x.origin;
  } catch (e) { return null; }
}
async function api() {
  const { apiBase } = await chrome.storage.sync.get({ apiBase: DEFAULT_API });
  // The site moved; a saved copy of the old default address means the default
  if (/^https:\/\/compass-dusky-tau\.vercel\.app\/?$/.test(apiBase || "")) return DEFAULT_API;
  return safeBase(apiBase) || DEFAULT_API;
}

// At most 4 requests at a time. A priority request (the token the page is about)
// goes to the front of the queue instead of waiting behind every badge on the page.
const queued = new Map(); // key -> run, while it waits in the queue
function limited(fn, prio, key) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      queued.delete(key);
      active++;
      try { resolve(await fn()); } catch (e) { reject(e); } finally { active--; if (queue.length) queue.shift()(); }
    };
    if (active < 4) run();
    else { queued.set(key, run); if (prio) queue.unshift(run); else queue.push(run); }
  });
}
// The same request is already waiting at the back: move it to the front
function promote(key) {
  const run = queued.get(key);
  if (!run) return;
  const i = queue.indexOf(run);
  if (i > 0) { queue.splice(i, 1); queue.unshift(run); }
}

async function getJson(path, key, ttl = TTL, prio = false) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  if (inflight.has(key)) { if (prio) promote(key); return inflight.get(key); }
  const p = limited(async () => {
    const base = await api();
    const r = await fetch(base + path, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(30000) });
    const d = await r.json().catch(() => null);
    if (!r.ok) throw new Error((d && d.error) || "request failed " + r.status);
    cache.set(key, { at: Date.now(), data: d });
    return d;
  }, prio, key).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  (async () => {
    try {
      if (msg.t === "badge") {
        reply({ ok: true, data: await getJson("/api/badge?q=" + encodeURIComponent(msg.q), "b:" + msg.q, TTL, !!msg.prio) });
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
