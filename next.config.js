/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The app draws no next/image pictures; turning the optimizer off closes the image endpoint advisories
  images: { unoptimized: true },
  poweredByHeader: false,
  // Safe defaults for every page and route
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
      ],
    }];
  },
};

module.exports = nextConfig;
