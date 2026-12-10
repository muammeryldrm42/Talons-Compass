const $ = (id) => document.getElementById(id);
chrome.storage.sync.get({ cashtags: true, addresses: true, disabledHosts: [], apiBase: "" }, (s) => {
  $("cashtags").checked = s.cashtags;
  $("addresses").checked = s.addresses;
  $("apiBase").value = s.apiBase === "https://talons-compass.vercel.app" || s.apiBase === "https://compass-dusky-tau.vercel.app" ? "" : s.apiBase;
  const ul = $("hosts");
  if (s.disabledHosts.length) {
    ul.textContent = "";
    for (const h of s.disabledHosts) {
      const li = document.createElement("li");
      li.textContent = h + " ";
      const b = document.createElement("button");
      b.textContent = "Turn back on";
      b.style.cssText = "padding:2px 8px;font-size:12px";
      b.onclick = () => chrome.storage.sync.get({ disabledHosts: [] }, (x) => chrome.storage.sync.set({ disabledHosts: x.disabledHosts.filter((y) => y !== h) }, () => li.remove()));
      li.append(b);
      ul.append(li);
    }
  }
});
$("save").onclick = () => {
  let api = $("apiBase").value.trim();
  if (api) {
    try {
      const x = new URL(api);
      const local = x.protocol === "http:" && (x.hostname === "localhost" || x.hostname === "127.0.0.1");
      if (x.protocol !== "https:" && !local) throw new Error("https only");
      api = x.origin;
    } catch (e) {
      $("saved").textContent = "The server address must start with https:// (http is allowed only for localhost).";
      return;
    }
  }
  chrome.storage.sync.set({ cashtags: $("cashtags").checked, addresses: $("addresses").checked, apiBase: api || "https://talons-compass.vercel.app" }, () => {
    $("saved").textContent = "Saved. Reload open pages to apply.";
  });
};
