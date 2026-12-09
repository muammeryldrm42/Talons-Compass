// Shared by the content script and the popup: builds the Compass card with DOM
// nodes and textContent only, so nothing from the network is parsed as HTML.
(function () {
  const C = { bullish: "#0c7f62", bearish: "#c03548", neutral: "#6b7d8f" };
  const LABEL = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };
  const TFS = ["15m", "1h", "4h", "1d"];

  // Links and pictures from the network are used only when they are https addresses (http only on this computer),
  // and a mint only when it is a real base58 address, so no answer can turn a button into script
  const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  function httpsUrl(u) {
    try {
      const x = new URL(String(u));
      const local = x.protocol === "http:" && (x.hostname === "localhost" || x.hostname === "127.0.0.1");
      return x.protocol === "https:" || local ? x.href : null;
    } catch (e) { return null; }
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  }
  // Answers are checked field by field: a number must be a number, a read must be one of the three
  const num = (v) => (typeof v === "number" && isFinite(v) ? v : null);
  const txt = (v, max) => (v === null || v === undefined || typeof v === "object" ? "" : String(v).slice(0, max || 200));
  const dirOf = (v) => (Object.prototype.hasOwnProperty.call(LABEL, v) ? v : null);

  function usd(n) {
    n = num(n);
    if (n === null) return "-";
    const a = Math.abs(n);
    if (a >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    if (a >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
    if (a >= 1) return "$" + n.toFixed(2);
    if (a === 0) return "$0";
    return "$" + n.toPrecision(3);
  }
  function pct(n) { n = num(n); return n === null ? "-" : (n >= 0 ? "+" : "") + n.toFixed(Math.abs(n) >= 10 ? 0 : 1) + "%"; }
  function callText(r) { const dir = dirOf(r.dir) || "neutral"; return r.strong === true ? "Strong " + LABEL[dir].toLowerCase() : LABEL[dir]; }

  const CSS = `
  :host { all: initial; }
  .card { font: 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #142a3e; background: #f6f8fa; border: 1px solid #cfd8e0; border-radius: 10px; box-shadow: 0 10px 30px rgba(20,42,62,.22); width: 300px; padding: 12px 14px; box-sizing: border-box; }
  .card.dark { color: #e6edf3; background: #16212c; border-color: #2c3b4a; }
  .head { display: flex; align-items: center; gap: 9px; }
  .logo { width: 28px; height: 28px; border-radius: 50%; object-fit: cover; background: #e2e8ee; flex: none; }
  .sym { font-weight: 800; font-size: 16px; }
  .name { color: #6b7d8f; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 160px; }
  .px { margin-left: auto; text-align: right; font-variant-numeric: tabular-nums; }
  .px b { display: block; font-size: 13px; }
  .up { color: #0c7f62; } .down { color: #c03548; } .muted { color: #6b7d8f; }
  .dark .up { color: #3fbf93; } .dark .down { color: #f0697c; }
  .read { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
  .chip { display: inline-block; padding: 2px 9px; border-radius: 999px; color: #fff; font-weight: 700; font-size: 12.5px; }
  .tfs { display: flex; gap: 3px; margin-left: auto; }
  .tf { font-size: 10.5px; padding: 1px 5px; border-radius: 4px; color: #fff; font-weight: 600; }
  .sum { margin-top: 8px; color: #4a5f73; font-size: 12.5px; }
  .dark .sum { color: #9fb0c0; }
  .rows { margin-top: 9px; border-top: 1px solid rgba(107,125,143,.25); padding-top: 8px; display: grid; gap: 4px; }
  .row { display: flex; justify-content: space-between; gap: 10px; font-size: 12.5px; }
  .row span:first-child { color: #6b7d8f; }
  .risk { margin-top: 8px; padding: 6px 8px; border-radius: 6px; background: rgba(192,53,72,.12); color: #c03548; font-size: 12px; font-weight: 600; }
  .btns { display: flex; gap: 6px; margin-top: 10px; }
  .btn { flex: 1; text-align: center; text-decoration: none; padding: 6px 8px; border-radius: 6px; font-weight: 700; font-size: 12.5px; border: 1px solid #142a3e; color: #142a3e; background: transparent; cursor: pointer; }
  .btn.ink { background: #142a3e; color: #fff; }
  .dark .btn { border-color: #e6edf3; color: #e6edf3; } .dark .btn.ink { background: #e6edf3; color: #16212c; }
  .foot { margin-top: 8px; font-size: 10.5px; color: #6b7d8f; display: flex; justify-content: space-between; }
  .foot a { color: inherit; }
  .loading { color: #6b7d8f; font-size: 12px; }
  `;

  // d: badge data from /api/badge; detail: { info, smart } or null while loading
  function render(root, d, detail, opts) {
    try { return draw(root, d, detail, opts); }
    catch (e) {
      // A malformed answer never breaks the page: show a plain message instead
      root.textContent = "";
      const card = el("div", "card" + (opts && opts.dark ? " dark" : ""));
      card.append(el("div", "loading", "Couldn't show this token."));
      root.append(card);
      return card;
    }
  }
  function draw(root, d, detail, opts) {
    root.textContent = "";
    const card = el("div", "card" + (opts && opts.dark ? " dark" : ""));
    if (!d || !d.found) { card.append(el("div", "loading", d && d.loading ? "Reading this token" : "Not a Solana token Compass can read.")); root.append(card); return card; }

    const head = el("div", "head");
    const logo = httpsUrl(d.image);
    if (logo) { const img = el("img", "logo"); img.src = logo; img.alt = ""; img.referrerPolicy = "no-referrer"; img.onerror = () => img.remove(); head.append(img); }
    const sym = txt(d.symbol, 24), name = txt(d.name, 60);
    const nm = el("div"); nm.append(el("div", "sym", sym), el("div", "name", name && name !== sym ? name : "Solana token")); head.append(nm);
    const ch = num(d.change24h);
    const px = el("div", "px"); px.append(el("b", null, usd(d.price)), el("span", ch !== null && ch < 0 ? "down" : "up", pct(ch))); head.append(px);
    card.append(head);

    const read = el("div", "read");
    if (d.read && typeof d.read === "object") {
      const score = num(d.read.score) ?? 0;
      const chip = el("span", "chip", callText(d.read) + " " + (score >= 0 ? "+" : "") + score.toFixed(2)); chip.style.background = C[dirOf(d.read.dir) || "neutral"]; read.append(chip);
      const tfs = el("div", "tfs");
      for (const t of TFS) { const v = d.read.tf && typeof d.read.tf === "object" ? dirOf(d.read.tf[t]) : null; const x = el("span", "tf", t); x.style.background = v ? C[v] : "#b8c4cf"; x.title = t + ": " + (v ? LABEL[v] : "not enough history"); tfs.append(x); }
      read.append(tfs);
    } else read.append(el("span", "muted", "Too new to read"));
    card.append(read);
    if (d.summary) card.append(el("div", "sum", txt(d.summary, 600)));
    if (d.risky === true) card.append(el("div", "risk", "High risk pool: " + (Array.isArray(d.risks) ? d.risks : []).slice(0, 2).map((x) => txt(x, 60)).join(", ")));

    const rows = el("div", "rows");
    if (!detail) rows.append(el("div", "loading", "Checking safety and smart money"));
    else {
      const i = detail.info;
      if (i && i.available) {
        const r = (k, v, cls) => { const row = el("div", "row"); row.append(el("span", null, k), el("b", cls || null, v)); rows.append(row); };
        const gs = num(i.gtScore); if (gs !== null) r("GeckoTerminal score", Math.round(gs) + "/100", gs >= 70 ? "up" : gs < 40 ? "down" : null);
        r("Mint / freeze", (i.mintAuthority === false ? "revoked" : i.mintAuthority ? "ACTIVE" : "?") + " / " + (i.freezeAuthority === false ? "revoked" : i.freezeAuthority ? "ACTIVE" : "?"), i.mintAuthority || i.freezeAuthority ? "down" : "up");
        const t10 = i.realHolders && i.realHolders.walletsCounted ? i.realHolders.top10 : i.holders && i.holders.top10;
        if (t10 !== null && t10 !== undefined) r("Top 10 wallets", t10.toFixed(0) + "% of supply", t10 >= 50 ? "down" : null);
        if (i.honeypot) r("Honeypot", "FLAGGED", "down");
      }
      const s = detail.smart && detail.smart.summary;
      if (s && s.count) {
        const known = s.count - s.unknown, inn = s.holding + s.trimming;
        const row = el("div", "row"); row.append(el("span", null, "Smart money"), el("b", inn / Math.max(1, known) >= 0.5 ? "up" : "down", inn + " of " + known + " winners still in")); rows.append(row);
      }
      liquidityRow(rows, d);
    }
    card.append(rows);

    const btns = el("div", "btns");
    const page = httpsUrl(d.url);
    const mint = MINT.test(String(d.mint || "")) ? d.mint : null;
    if (page) { const open = el("a", "btn ink", "Open"); open.href = page; open.target = "_blank"; open.rel = "noopener noreferrer"; btns.append(open); }
    if (page && mint) { const check = el("a", "btn", "Full check"); check.href = new URL("/check?q=" + mint, page).href; check.target = "_blank"; check.rel = "noopener noreferrer"; btns.append(check); }
    if (mint) { const buy = el("a", "btn", "Buy on Jupiter"); buy.href = "https://jup.ag/swap/SOL-" + mint; buy.target = "_blank"; buy.rel = "noopener noreferrer"; btns.append(buy); }
    card.append(btns);
    const foot = el("div", "foot"); foot.append(el("span", null, "Talons Compass"), el("span", null, "Data by CoinGecko API")); card.append(foot);
    root.append(card);
    return card;
  }
  function liquidityRow(rows, d) { const row = el("div", "row"); row.append(el("span", null, "Liquidity"), el("b", null, usd(d.liquidity))); rows.append(row); }

  self.TalonsCard = { render, CSS, C, LABEL };
})();
