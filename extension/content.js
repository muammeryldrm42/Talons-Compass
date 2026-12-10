// Finds $CASHTAGS and Solana addresses on the page, puts a small Compass badge
// next to each, and opens a card on hover. On token pages of DEX sites it adds
// one floating badge for that token.
(function () {
  if (window.__talonsCompass) return;
  window.__talonsCompass = true;

  // $WIF, $wif and $Wif all count; "a$b" in code does not
  const CASH = /(?<![A-Za-z0-9])\$([A-Za-z][A-Za-z0-9]{1,9})\b/g;
  // Written in lower case these are usually words, not tickers
  const LOWER_SKIP = new Set(["THE", "AND", "FOR", "YOU", "ARE", "NOT", "ALL", "CAN", "GET", "OUT", "NOW", "NEW", "ONE", "TWO", "OUR", "ITS", "HIS", "HER", "ANY", "HAS", "WAS", "WHO", "HOW", "WHY", "YES", "OK", "NO", "UP", "IN", "ON", "TO", "ME", "MY", "WE", "US", "IT", "IS", "BE", "DO", "GO", "SO", "IF", "OR", "AT", "BY", "OF", "AN", "AS", "THIS", "THAT", "WITH", "FROM", "HAVE", "WILL", "JUST", "LIKE", "WHAT", "WHEN", "THEN", "THAN", "THEM", "THEY", "YOUR", "BEEN", "MORE", "SOME", "ONLY", "ALSO", "VAR", "LET", "CONST", "NULL", "TRUE", "FALSE", "ROOT", "HOME", "PATH", "USER", "ENV"]);
  // Links to a token page: the address is in the link even when the text shows "7xKX...9Abc"
  const B58L = "([1-9A-HJ-NP-Za-km-z]{32,44})";
  const TOKEN_LINKS = [
    new RegExp("solscan\\.io/token/" + B58L),
    new RegExp("birdeye\\.so/(?:solana/)?token/" + B58L),
    new RegExp("birdeyeterminal\\.com/(?:solana/)?token/" + B58L),
    new RegExp("dexscreener\\.com/solana/" + B58L),
    new RegExp("geckoterminal\\.com/solana/(?:pools|tokens)/" + B58L),
    new RegExp("pump\\.fun/(?:coin/)?" + B58L),
    new RegExp("jup\\.ag/(?:swap/[^?#]*?|tokens/)" + B58L),
    new RegExp("gmgn\\.ai/sol/token/(?:[A-Za-z0-9]+_)?" + B58L),
  ];
  const linked = new WeakSet(); // links already given a badge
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
  // The Talons Compass mark: ring and north needle take the read's color, the south needle stays brass.
  // Inline styles so the site's CSS can't restyle it.
  function compassSvg(size) {
    return '<svg viewBox="0 0 22 22" width="' + size + '" height="' + size + '" aria-hidden="true" style="display:block;width:' + size + 'px;height:' + size + 'px;overflow:visible">' +
      '<circle cx="11" cy="11" r="9.4" style="fill:#fff;stroke:currentColor;stroke-width:2.6"></circle>' +
      '<polygon points="11,3.4 13.8,11 8.2,11" style="fill:currentColor;stroke:none"></polygon>' +
      '<polygon points="11,18.6 13.8,11 8.2,11" style="fill:#a87a2a;stroke:none"></polygon></svg>';
  }

  function badgeEl(q) {
    const b = document.createElement("span");
    b.className = "tcx-badge";
    b.dataset.q = q;
    b.setAttribute("role", "button");
    b.setAttribute("tabindex", "0");
    b.setAttribute("aria-label", "Talons Compass read for " + q);
    b.style.cssText = "display:inline-block;width:14px;height:14px;line-height:0;margin:0 2px 0 3px;vertical-align:-2px;cursor:pointer;color:" + COLORS.loading + ";transition:transform .12s;";
    b.innerHTML = compassSvg(14);
    b.addEventListener("mouseenter", () => { b.style.transform = "scale(1.35)"; showCard(b); });
    b.addEventListener("mouseleave", () => { b.style.transform = ""; hideCardSoon(); });
    b.addEventListener("focus", () => showCard(b));
    b.addEventListener("blur", hideCardSoon);
    // A badge inside a link (X cashtags, short address links) opens the card, not the link
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); showCard(b, true); });
    return b;
  }

  function paint(b, d) {
    if (d === "none" || (d && !d.found)) { b.remove(); return; }
    if (d === "loading" || !d) return;
    const dir = d.read ? d.read.dir : "neutral";
    b.style.color = d.risky ? "#c03548" : COLORS[dir];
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
      if (settings.cashtags) for (const m of text.matchAll(CASH)) {
        const raw = m[1], sym = raw.toUpperCase();
        if (IGNORE.has(sym)) continue;
        if (raw === raw.toLowerCase() && LOWER_SKIP.has(sym)) continue;
        hits.push({ end: m.index + m[0].length, q: "$" + sym });
      }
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

  // Short links to token pages ("7xKX...9Abc"): the badge goes at the end of the link,
  // only for links that sit in a line of text, so table rows and cards keep their layout
  function scanLinks(root) {
    if (!settings.addresses || count >= MAX_BADGES || !root || root.nodeType !== 1) return;
    const links = root.matches?.("a[href]") ? [root] : [...root.querySelectorAll("a[href]")];
    for (const a of links) {
      if (count >= MAX_BADGES) break;
      if (linked.has(a)) continue;
      linked.add(a);
      if (a.closest(".tcx-badge, #tcx-host, #tcx-page-host") || a.querySelector(".tcx-badge")) continue;
      let q = null;
      for (const re of TOKEN_LINKS) { const m = a.href.match(re); if (m) { q = m[1]; break; } }
      if (!q || !/[1-9]/.test(q) || !/[a-z]/.test(q) || !/[A-Z]/.test(q)) continue;
      const text = (a.textContent || "").trim();
      if (!text || text.length > 48 || text.includes(q)) continue; // the full address in the text is badged already
      if (a.children.length > 3 || !getComputedStyle(a).display.startsWith("inline")) continue;
      const b = badgeEl(q);
      a.append(b);
      seen.observe(b);
      count++;
    }
  }

  // New tweets and messages load as you scroll
  let pending = new Set(), timer = 0;
  const mo = new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n.nodeType === 1 && !n.closest?.("#tcx-host, #tcx-page-host") && !n.classList?.contains("tcx-badge")) pending.add(n);
      else if (n.nodeType === 3 && n.parentElement) pending.add(n.parentElement);
    }
    clearTimeout(timer);
    timer = setTimeout(() => { const list = [...pending]; pending = new Set(); for (const el of list) if (el.isConnected) { scan(el); scanLinks(el); } }, 350);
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
  // One pill for the token the page is about. It lives in its own shadow root so the
  // site's CSS can't touch it, sits on the top layer, can be dragged out of the way of
  // other extensions (the spot is remembered per site) and says what happened instead
  // of disappearing.
  const B58 = "[1-9A-HJ-NP-Za-km-z]{32,44}";
  const PAGE = [
    ["dexscreener.com", new RegExp("/solana/(" + B58 + ")", "i")],
    ["birdeye.so", new RegExp("/(?:solana/)?token/(" + B58 + ")", "i")],
    ["birdeyeterminal.com", new RegExp("/(?:solana/)?token/(" + B58 + ")", "i")],
    ["solscan.io", new RegExp("/token/(" + B58 + ")", "i")],
    ["geckoterminal.com", new RegExp("/solana/(?:pools|tokens)/(" + B58 + ")", "i")],
    ["coingecko.com", new RegExp("/solana/(" + B58 + ")", "i")],
  ];
  const POS_KEY = "pillPos:" + location.hostname;
  let pageKey = null, closedKey = null, pillHost = null, pill = null, pillDot = null, pillLabel = null;

  function pageToken() {
    const h = location.hostname.replace(/^www\./, "");
    for (const [site, re] of PAGE) {
      if (h !== site && !h.endsWith("." + site)) continue;
      const m = (location.pathname + location.search).match(re);
      if (m) return properCase(m[1]);
    }
    if (h === "coingecko.com" || h.endsWith(".coingecko.com")) return coingeckoCoinMint();
    return null;
  }

  // CoinGecko coin pages (/en/coins/pudgy-penguins) name the coin, not its address.
  // A coin that lives on Solana links its contract to Solscan; others get no pill.
  function coingeckoCoinMint() {
    if (!/^\/(?:[a-z]{2}(?:-[a-z]{2,4})?\/)?coins\/[a-z0-9-]+\/?$/i.test(location.pathname)) return null;
    const a = document.querySelector('a[href^="https://solscan.io/token/"]');
    const m = a && a.getAttribute("href").match(/^https:\/\/solscan\.io\/token\/([1-9A-HJ-NP-Za-km-z]{32,44})(?:[?#/]|$)/);
    return m ? m[1] : null;
  }

  // DexScreener writes Solana addresses in lower case in its own links, but they are
  // case sensitive. Take the real spelling from a link on the page (its Solscan links
  // keep it); until the page has one, there is no token to ask about yet.
  const cased = new Map(); // lower case address -> real spelling
  function properCase(id) {
    if (/[A-Z]/.test(id)) return id;
    const low = id.toLowerCase();
    if (cased.has(low)) return cased.get(low);
    for (const a of document.querySelectorAll("a[href]")) {
      const found = a.href.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g);
      if (found) for (const x of found) if (x.toLowerCase() === low) { cased.set(low, x); return x; }
    }
    return null;
  }

  function setPill(color, text, title, muted) {
    if (!pill) return;
    pillDot.style.color = color;
    pillLabel.textContent = text;
    pill.title = title || "";
    pill.classList.toggle("muted", !!muted);
  }

  function removePill() {
    if (pillHost) pillHost.remove();
    pillHost = pill = pillDot = pillLabel = null;
  }

  function buildPill(q) {
    removePill();
    pillHost = document.createElement("div");
    pillHost.id = "tcx-page-host";
    pillHost.style.cssText = "all:initial;position:fixed;right:18px;bottom:18px;z-index:2147483647;";
    const sh = pillHost.attachShadow({ mode: "open" });
    sh.innerHTML = '<style>' +
      '.p{display:flex;align-items:center;gap:8px;padding:8px 8px 8px 14px;border-radius:999px;border:1px solid #cfd8e0;background:#142a3e;color:#fff;' +
      'font:600 13px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.28);cursor:grab;user-select:none;white-space:nowrap;touch-action:none}' +
      '.p.muted{background:#4a5f73}.p.drag{cursor:grabbing}' +
      '.d{width:18px;height:18px;flex:none;line-height:0}' +
      '.x{all:unset;cursor:pointer;color:#fff;opacity:.55;font:700 14px/1 sans-serif;padding:2px 5px;border-radius:50%}.x:hover{opacity:1;background:rgba(255,255,255,.15)}' +
      '</style><div class="p" role="button" tabindex="0"><span class="d">' + compassSvg(18) + '</span><span class="l"></span><button class="x" aria-label="Hide on this page" title="Hide on this page">\u00d7</button></div>';
    pill = sh.querySelector(".p");
    pillDot = sh.querySelector(".d");
    pillLabel = sh.querySelector(".l");
    pill.dataset.q = q;
    setPill(COLORS.loading, "Compass: reading");

    sh.querySelector(".x").addEventListener("click", (e) => { e.stopPropagation(); closedKey = q; removePill(); if (host) host.style.display = "none"; });

    // Dragging; a press that doesn't move is a click
    let start = null, moved = false;
    pill.addEventListener("pointerdown", (e) => {
      if (e.target.closest && e.target.closest(".x")) return;
      const r = pillHost.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, right: window.innerWidth - r.right, bottom: window.innerHeight - r.bottom };
      moved = false;
      pill.setPointerCapture(e.pointerId);
    });
    pill.addEventListener("pointermove", (e) => {
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      moved = true;
      pill.classList.add("drag");
      if (host) host.style.display = "none";
      const w = pillHost.offsetWidth, h = pillHost.offsetHeight;
      const right = Math.min(window.innerWidth - w - 4, Math.max(4, start.right - dx));
      const bottom = Math.min(window.innerHeight - h - 4, Math.max(4, start.bottom - dy));
      pillHost.style.right = right + "px";
      pillHost.style.bottom = bottom + "px";
    });
    pill.addEventListener("pointerup", () => {
      if (!start) return;
      start = null;
      pill.classList.remove("drag");
      if (moved) {
        chrome.storage.local.set({ [POS_KEY]: { right: parseInt(pillHost.style.right, 10), bottom: parseInt(pillHost.style.bottom, 10) } });
      } else if (pill.dataset.state === "error") {
        loadPill(q);
      } else {
        showCard(pill, true);
      }
    });
    pill.addEventListener("mouseenter", () => { if (!start && pill.dataset.state === "ok") showCard(pill); });
    pill.addEventListener("mouseleave", hideCardSoon);

    chrome.storage.local.get({ [POS_KEY]: null }, (o) => {
      const pos = o[POS_KEY];
      if (pos && pillHost) {
        pillHost.style.right = Math.min(window.innerWidth - 60, Math.max(4, pos.right)) + "px";
        pillHost.style.bottom = Math.min(window.innerHeight - 40, Math.max(4, pos.bottom)) + "px";
      }
    });
    document.documentElement.append(pillHost);
    loadPill(q);
  }

  // Asks for the read at the front of the queue, and once more if it fails
  function loadPill(q, attempt = 0) {
    if (!pill || pageKey !== q) return;
    pill.dataset.state = "loading";
    setPill(COLORS.loading, "Compass: reading");
    chrome.runtime.sendMessage({ t: "badge", q, prio: true }, (res) => {
      void chrome.runtime.lastError; // the worker restarted; handled as a failed answer
      if (!pill || pageKey !== q) return;
      if (!res || !res.ok) {
        if (attempt === 0) { setTimeout(() => loadPill(q, 1), 2500); return; }
        pill.dataset.state = "error";
        setPill("#d9a23a", "Compass: couldn't load, click to retry", res && res.error ? res.error : "No answer from the Compass server", true);
        return;
      }
      const d = res.data;
      results.set(q, d && d.found ? d : "none");
      if (!d || !d.found) {
        pill.dataset.state = "none";
        const why = d && d.reason === "stablecoin" ? "Stablecoin, nothing to read" : "No Compass read yet";
        setPill(COLORS.loading, why, "CoinGecko doesn't list a Solana pool for this token yet, often because it is still on its launchpad", true);
        return;
      }
      pill.dataset.state = "ok";
      pageAddrs = [d.mint, d.pool].filter((a) => typeof a === "string" && a.length >= 32);
      pageSym = String(d.symbol || "").replace(/^\$/, "").trim();
      if (d.mint) results.set(d.mint, d);
      markShortAddrs();
      markPageSymbol();
      const dir = d.read ? d.read.dir : "neutral";
      setPill(d.risky ? "#c03548" : COLORS[dir],
        d.symbol + ": " + (d.read ? (d.read.strong ? "Strong " : "") + (dir === "bullish" ? "Buy" : dir === "bearish" ? "Sell" : "Neutral") : "too new to read"),
        "Talons Compass read. Drag to move, hover for details.");
    });
  }

  // DEX token pages show the token's address shortened ("EKpQ...zcjm") next to a copy
  // button. Once the pill knows the page's mint and pool, put a mark after those.
  let pageAddrs = [];
  // The token's name in the page header ("PENGU / SOL") gets one mark, like a cashtag does
  let pageSym = "";
  let symMark = null;
  let symSkip = false;
  const TOP_AREA = 700; // px from the top of the page where a token page shows its name
  function markPageSymbol() {
    if (!pageSym || !pageAddrs.length || !document.body) return;
    if (symMark && symMark.isConnected) return;
    if (symSkip) return;
    // The page writes the name as a cashtag ("$WIF"): the cashtag scan has marked it already
    if ((document.body.innerText || "").includes("$" + pageSym)) { symSkip = true; return; }
    // A visible page heading that names the token: mark its first words (GeckoTerminal's
    // "PENGU / SOL", CoinGecko's "Pudgy Penguins")
    const symRe = new RegExp("(^|[^A-Za-z0-9])" + pageSym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^A-Za-z0-9]|$)");
    for (const h1 of document.querySelectorAll("h1")) {
      const r = h1.getBoundingClientRect();
      if (!r.width || !r.height || !symRe.test(h1.innerText || "")) continue;
      const tw = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue && n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
      const first = tw.nextNode();
      if (!first || first.parentElement.closest(".tcx-badge")) break;
      const next = first.nextSibling;
      if (next && next.classList && next.classList.contains("tcx-badge")) { symMark = next; return; }
      const b = badgeEl(pageAddrs[0]);
      first.parentNode.insertBefore(b, next);
      paint(b, results.get(pageAddrs[0]));
      symMark = b;
      return;
    }
    // Sites without a heading (Solscan) put the full name in large type at the top; the
    // tab title says it as "Pudgy Penguins (PENGU)"
    const want = [pageSym];
    const tm = document.title.match(/^\s*([^|(]{2,40}?)\s*\(\$?([^)]{1,15})\)/);
    if (tm && tm[2].trim().toUpperCase() === pageSym.toUpperCase()) want.push(tm[1].trim()); // "$WIF" is a cashtag and gets its mark from the cashtag scan
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const t = n.nodeValue && n.nodeValue.trim();
        if (!t || t.length > 24 || !want.includes(t)) return NodeFilter.FILTER_REJECT;
        const p = n.parentElement;
        if (!p || SKIP.has(p.tagName) || p.closest(".tcx-badge, #tcx-host, #tcx-page-host")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    // The header shows the name in the biggest type; tickers and tables use small type
    let best = null, bestSize = 0, seen = 0;
    while (walker.nextNode() && seen < 60) {
      const n = walker.currentNode;
      seen++;
      const box = n.parentElement.getBoundingClientRect();
      if (!box.width || !box.height) continue; // hidden copies (menus, other layouts)
      if (box.top + window.scrollY > TOP_AREA) continue; // the header, not tables further down
      const size = parseFloat(getComputedStyle(n.parentElement).fontSize) || 0;
      if (size > bestSize) { best = n; bestSize = size; }
    }
    if (!best) return;
    const after = best.nextSibling;
    if (after && after.classList && after.classList.contains("tcx-badge")) { symMark = after; return; }
    const mint = pageAddrs[0];
    const b = badgeEl(mint);
    best.parentNode.insertBefore(b, after);
    paint(b, results.get(mint));
    symMark = b;
  }
  const SHORT = /^\s*([1-9A-HJ-NP-Za-km-z]{2,8})\s*(?:\.{2,3}|\u2026)\s*([1-9A-HJ-NP-Za-km-z]{2,8})\s*$/;
  const shortDone = new WeakSet();
  function markShortAddrs() {
    if (!pageAddrs.length || !settings.addresses || !document.body) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (shortDone.has(n) || !p || SKIP.has(p.tagName) || p.closest(".tcx-badge, #tcx-host, #tcx-page-host")) return NodeFilter.FILTER_REJECT;
        const t = n.nodeValue;
        return t && t.length <= 24 && (t.includes("...") || t.includes("\u2026")) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) {
      shortDone.add(n);
      const m = n.nodeValue.match(SHORT);
      if (!m) continue;
      const addr = pageAddrs.find((a) => a.startsWith(m[1]) && a.endsWith(m[2]));
      if (!addr) continue;
      const next = n.nextSibling;
      if (next && next.classList && next.classList.contains("tcx-badge")) continue;
      const mint = pageAddrs[0];
      const b = badgeEl(mint);
      n.parentNode.insertBefore(b, next);
      paint(b, results.get(mint));
    }
  }

  function pagePill() {
    const q = pageToken();
    if (q !== pageKey) {
      pageKey = q;
      pageAddrs = [];
      pageSym = "";
      symMark = null;
      symSkip = false;
      if (!q || q === closedKey) { removePill(); return; }
      buildPill(q);
      return;
    }
    // Some sites rebuild the page and drop nodes they didn't make: put the pill back
    if (pillHost && !pillHost.isConnected) document.documentElement.append(pillHost);
    markShortAddrs();
    markPageSymbol();
  }

  // ---------- start ----------
  chrome.storage.sync.get({ cashtags: true, addresses: true, disabledHosts: [] }, (s) => {
    settings = s;
    if ((s.disabledHosts || []).includes(location.hostname)) return;
    scan(document.body);
    scanLinks(document.body);
    mo.observe(document.body, { childList: true, subtree: true });
    pagePill();
    setInterval(pagePill, 1200); // single page apps change the URL without reloading
  });
})();
