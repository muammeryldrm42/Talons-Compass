const send = (msg) => new Promise((res) => chrome.runtime.sendMessage(msg, res));
const $ = (id) => document.getElementById(id);

(async () => {
  const a = await send({ t: "api" });
  const base = a && a.ok ? a.data : "https://compass-dusky-tau.vercel.app";
  $("site").href = base;

  // Today's headline from Compass Daily
  send({ t: "daily" }).then((r) => {
    const box = $("today");
    box.textContent = "";
    if (!r || !r.ok || !r.data) { const s = document.createElement("span"); s.className = "muted"; s.textContent = "Today's report couldn't load."; box.append(s); return; }
    const k = document.createElement("div"); k.className = "k"; k.textContent = "Compass Daily";
    const h = document.createElement("div"); h.className = "h"; h.textContent = r.data.headline;
    const l = document.createElement("a"); l.href = base + "/daily"; l.target = "_blank"; l.rel = "noopener"; l.textContent = "Read the report"; l.style.cssText = "font-size:12px;color:#4a5f73";
    box.append(k, h, l);
  });

  // Search
  $("search").addEventListener("submit", async (e) => {
    e.preventDefault();
    const raw = $("q").value.trim();
    if (!raw) return;
    const q = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(raw) ? raw : "$" + raw.replace(/^\$/, "").toUpperCase();
    const host = $("result");
    const style = document.createElement("style"); style.textContent = TalonsCard.CSS.replace(":host { all: initial; }", "");
    host.textContent = ""; host.append(style);
    const box = document.createElement("div"); host.append(box);
    TalonsCard.render(box, { loading: true }, null);
    const r = await send({ t: "badge", q });
    const d = r && r.ok ? r.data : null;
    TalonsCard.render(box, d && d.found ? d : { found: false }, null);
    if (d && d.found) {
      const det = await send({ t: "detail", mint: d.mint });
      TalonsCard.render(box, d, det && det.ok ? det.data : { info: null, smart: null });
    }
  });

  // Badges on the current site
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }).catch(() => [null]);
  let host = "";
  try { const u = tab && tab.url ? new URL(tab.url) : null; host = u && /^https?:$/.test(u.protocol) ? u.hostname : ""; } catch { host = ""; }
  const { disabledHosts } = await chrome.storage.sync.get({ disabledHosts: [] });
  $("here").checked = !!host && !disabledHosts.includes(host);
  $("here").disabled = !host;
  if (!host) $("here").parentElement.style.display = "none";
  $("here-label").textContent = host ? "Badges on " + host : "Badges on this site";
  $("here").addEventListener("change", async () => {
    const { disabledHosts: list } = await chrome.storage.sync.get({ disabledHosts: [] });
    const next = $("here").checked ? list.filter((h) => h !== host) : [...new Set([...list, host])];
    await chrome.storage.sync.set({ disabledHosts: next });
    if (tab && tab.id) chrome.tabs.reload(tab.id);
  });
})();
