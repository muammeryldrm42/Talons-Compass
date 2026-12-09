import type { MetadataRoute } from "next";

const SITE = "https://compass-dusky-tau.vercel.app";

// Pages are open to search engines; the API routes are not pages
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: "/api/" }], sitemap: `${SITE}/sitemap.xml` };
}
