import type { MetadataRoute } from "next";

const SITE = "https://compass-dusky-tau.vercel.app";
const PAGES = [
  "", "/map", "/sectors", "/screener", "/wallet", "/docs", "/extension", "/privacy",
  "/launches", "/fresh", "/new-listings", "/launchpads",
  "/check", "/plan", "/positions", "/multi", "/smart", "/briefing",
  "/daily", "/searched", "/narratives", "/holders", "/dilution", "/insiders", "/futures", "/dexes", "/ath", "/stablecoins", "/treasuries",
  "/memes", "/video",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return PAGES.map((p) => ({ url: `${SITE}${p}`, lastModified: now, changeFrequency: p === "" || p === "/daily" ? "hourly" : "daily", priority: p === "" ? 1 : 0.7 }));
}
