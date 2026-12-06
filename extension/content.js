// Finds $CASHTAGS and Solana addresses on the page, puts a small Compass badge
// next to each, and opens a card on hover. On token pages of DEX sites it adds
// one floating badge for that token.
(function () {
  if (window.__talonsCompass) return;
  window.__talonsCompass = true;

  const CASH = /\$([A-Z][A-Z0-9]{1,9})\b/g;
  const ADDR = /(?:^|[^1-9A-HJ-NP-Za-km-z])([1-9A-HJ-NP-Za-km-z]{32,44})(?![1-9A-HJ-NP-Za-km-z])/g;
  // Fiat, majors from other chains and stablecoins: never Solana-native, skip the request
  const IGNORE = new Set(["USD", "EUR", "GBP", "TRY", "JPY", "BTC", "ETH", "BNB", "XRP", "ADA", "DOGE", "TRX", "AVAX", "DOT", "LINK", "MATIC", "POL", "LTC", "BCH", "TON", "SUI", "APT", "ARB", "OP", "USDC", "USDT", "DAI", "SPX", "QQQ", "NVDA", "TSLA", "AAPL", "MSFT", "AMZN", "META", "GOOG", "GOOGL"]);
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "SVG", "CANVAS", "IFRAME"]);
  const MAX_BADGES = 120;
  const COLORS = { loading: "#b8c4cf", bullish: "#0c7f62", bearish: "#c03548", neutral: "#8a99a8" };

  let settings = { cashtags: true, addresses: true, disabledHosts: [] };
  const results = new Map(); // q -> data | "loading" | "none"
  const waiting = new Map(); // q -> Set of badge elements
  let count = 0;
  const done = new WeakSet(); // text nodes already scanned, including the pieces we split off

  const dark = () => {
    const bg = getComputedStyle(document.body || document.documentElement).backgroundColor.match(/\d+/g);
    if (!bg || bg.length < 3) return false;
    return (0.299 * +bg[0] + 0.587 * +bg[1] + 0.114 * +bg[2]) < 110;
  };

  // ---------- badges ----------
  function badgeEl(q) {
    const b = document.createElement("span");
    b.className = "tcx-badge";
    b.dataset.q = q;
    b.setAttribute("role", "button");
    b.setAttribute("tabindex", "0");
    b.setAttribute("aria-label", "Talons Compass read for " + q);
    b.style.cssText = "display:inline-block;width:9px;height:9px;border-radius:50%;margin:0 2px 0 3px;vertical-align:middle;cursor:pointer;box-shadow:0 0 0 2px rgba(255,255,255,.85);background:" + COLORS.loading + ";transition:transform .12s;";
    b.addEventListener("mouseenter", () => { b.style.transform = "scale(1.35)"; showCard(b); });
    b.addEventListener("mouseleave", () => { b.style.transform = ""; hideCardSoon(); });
    b.addEventListener("focus", () => showCard(b));
    b.addEventListener("blur", hideCardSoon);
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); showCard(b, true); });
    return b;
  }

  function paint(b, d) {
    if (d === "none" || (d && !d.found)) { b.remove(); return; }
    if (d === "loading" || !d) return;
    const dir = d.read ? d.read.dir : "neutral";
    b.style.background = d.risky ? "#c03548" : COLORS[dir];
    b.title = d.symbol + ": " + (d.read ? (d.read.strong ? "Strong " : "") + (dir === "bullish" ? "Buy" : dir === "bearish" ? "Sell" : "Neutral") : "too new to read") + " (Talons Compass)";
  }

  function want(q, b) {
    const r = results.get(q);
    if (r && r !== "loading") { paint(b, r); return; }
    if (!waiting.has(q)) waiting.set(q, new Set());
    waiting.get(q).add(b);
    if (r === "loading") return;
    results.set(q, "loading");
    chrome.runtime.sendMessage({ t: "badge", q }, (res) => {
      const d = res && res.ok ? res.data : null;
      results.set(q, d && d.found ? d : "none");
      for (const x of waiting.get(q) || []) paint(x, results.get(q));
      waiting.delete(q);
    });
  }

  // Only ask for badges the reader can see
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      seen.unobserve(e.target);
      want(e.target.dataset.q, e.target);
    }
  }, { rootMargin: "200px" });

  function scan(root) {
    if (count >= MAX_BADGES || !root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (done.has(n)) return NodeFilter.FILTER_REJECT;
        if (!p || SKIP.has(p.tagName) || p.isContentEditable || p.closest(".tcx-badge, #tcx-host, #tcx-page, [contenteditable='true']")) return NodeFilter.FILTER_REJECT;
        const t = n.nodeValue;
        return t && t.length >= 3 && (t.includes("$") || t.length >= 32) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) {
      if (count >= MAX_BADGES) break;
      done.add(n);
      const text = n.nodeValue;
      const hits = [];
      if (settings.cashtags) for (const m of text.matchAll(CASH)) if (!IGNORE.has(m[1])) hits.push({ end: m.index + m[0].length, q: "$" + m[1] });
      if (settings.addresses) for (const m of text.matchAll(ADDR)) {
        const s = m[1];
        if (!/[1-9]/.test(s) || !/[a-z]/.test(s) || !/[A-Z]/.test(s)) continue; // looks like a real base58 key
        hits.push({ end: m.index + m[0].length, q: s });
      }
      if (!hits.length) continue;
      hits.sort((a, b) => b.end - a.end); // insert from the end so offsets stay valid
      let node = n;
      for (const h of hits) {
        if (count >= MAX_BADGES) break;
        const tail = node.splitText(h.end);
        done.add(tail);
        const b = badgeEl(h.q);
        tail.parentNode.insertBefore(b, tail);
        seen.observe(b);
        count++;
      }
    }
  }

  // New tweets and messages load as you scroll
  let pending = new Set(), timer = 0;
  const mo = new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n.nodeType === 1 && !n.closest?.("#tcx-host, #tcx-page") && !n.classList?.contains("tcx-badge")) pending.add(n);
      else if (n.nodeType === 3 && n.parentElement) pending.add(n.parentElement);
    }
    clearTimeout(timer);
    timer = setTimeout(() => { const list = [...pending]; pending = new Set(); for (const el of list) if (el.isConnected) scan(el); }, 350);
  });

  // ---------- card ----------
  let host, shadow, hideTimer, current;
  function ensureHost() {
    if (host) return;
    host = document.createElement("div");
    host.id = "tcx-host";
    host.style.cssText = "position:fixed;z-index:2147483646;top:0;left:0;display:none;";
    shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = self.TalonsCard.CSS;
    const box = document.createElement("div");
    shadow.append(style, box);
    host.addEventListener("mouseenter", () => clearTimeout(hideTimer));
    host.addEventListener("mouseleave", hideCardSoon);
    document.documentElement.append(host);
  }
  function place(anchor) {
    const r = anchor.getBoundingClientRect();
    const w = 300, h = host.offsetHeight || 260;
    const vw = document.documentElement.clientWidth || window.innerWidth;
    let x = Math.min(vw - w - 10, Math.max(10, r.left - 20));
    let y = r.bottom + 8;
    if (y + h > window.innerHeight - 10) y = Math.max(10, r.top - h - 8);
    host.style.left = x + "px"; host.style.top = y + "px";
  }
  function showCard(anchor, sticky) {
    ensureHost();
    clearTimeout(hideTimer);
    const q = anchor.dataset.q;
    current = q;
    const box = shadow.lastChild;
    const d = results.get(q);
    const isDark = dark();
    self.TalonsCard.render(box, d && d !== "loading" && d !== "none" ? d : { loading: true }, null, { dark: isDark });
    host.style.display = "block";
    place(anchor);
    const withDetail = (data) => {
      if (!data || !data.found) return;
      chrome.runtime.sendMessage({ t: "detail", mint: data.mint }, (res) => {
        if (current !== q) return;
        self.TalonsCard.render(box, data, res && res.ok ? res.data : { info: null, smart: null }, { dark: isDark });
        place(anchor);
      });
    };
    if (d && d !== "loading" && d !== "none") withDetail(d);
    else chrome.runtime.sendMessage({ t: "badge", q }, (res) => {
      const data = res && res.ok ? res.data : null;
      results.set(q, data && data.found ? data : "none");
      if (current !== q) return;
      self.TalonsCard.render(box, data && data.found ? data : { found: false }, null, { dark: isDark });
      place(anchor);
      withDetail(data);
    });
    if (sticky) clearTimeout(hideTimer);
  }
  function hideCardSoon() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { if (host) host.style.display = "none"; current = null; }, 280);
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && host) host.style.display = "none"; });

  // ---------- floating badge on token pages ----------
  const PAGE = [
    [/dexscreener\.com\/solana\/([1-9A-HJ-NP-Za-km-z]{32,44})/i],
    [/birdeye\.so\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})/i],
    [/solscan\.io\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})/i],
    [/geckoterminal\.com\/solana\/pools\/([1-9A-HJ-NP-Za-km-z]{32,44})/i],
    [/coingecko\.com\/.*\/solana\/([1-9A-HJ-NP-Za-km-z]{32,44})/i],
  ];
  let pageKey = null, pill = null;
  function pagePill() {
    let q = null;
    for (const [re] of PAGE) { const m = location.href.match(re); if (m) { q = m[1]; break; } }
    if (q === pageKey) return;
    pageKey = q;
    if (pill) { pill.remove(); pill = null; }
    if (!q) return;
    pill = document.createElement("button");
    pill.id = "tcx-page";
    pill.dataset.q = q;
    pill.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:2147483645;display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;border:1px solid #cfd8e0;background:#142a3e;color:#fff;font:600 13px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);cursor:pointer;";
    const dot = document.createElement("span");
    dot.style.cssText = "width:10px;height:10px;border-radius:50%;background:" + COLORS.loading;
    const label = document.createElement("span");
    label.textContent = "Compass: reading";
    pill.append(dot, label);
    pill.addEventListener("mouseenter", () => showCard(pill));
    pill.addEventListener("mouseleave", hideCardSoon);
    pill.addEventListener("click", () => showCard(pill, true));
    document.documentElement.append(pill);
    chrome.runtime.sendMessage({ t: "badge", q }, (res) => {
      const d = res && res.ok ? res.data : null;
      results.set(q, d && d.found ? d : "none");
      if (!pill || pageKey !== q) return;
      if (!d || !d.found) { pill.remove(); pill = null; return; }
      const dir = d.read ? d.read.dir : "neutral";
      dot.style.background = d.risky ? "#c03548" : COLORS[dir];
      label.textContent = d.symbol + ": " + (d.read ? (d.read.strong ? "Strong " : "") + (dir === "bullish" ? "Buy" : dir === "bearish" ? "Sell" : "Neutral") : "too new to read");
    });
  }

  // ---------- start ----------
  chrome.storage.sync.get({ cashtags: true, addresses: true, disabledHosts: [] }, (s) => {
    settings = s;
    if ((s.disabledHosts || []).includes(location.hostname)) return;
    scan(document.body);
    mo.observe(document.body, { childList: true, subtree: true });
    pagePill();
    setInterval(pagePill, 1200); // single page apps change the URL without reloading
  });
})();
