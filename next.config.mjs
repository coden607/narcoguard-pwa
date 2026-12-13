/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  outputFileTracingRoot: process.cwd(),
  images: {
    unoptimized: true,
  },
  poweredByHeader: false,
  async redirects() {
    return [
      // Old/bookmarked names for pages that live elsewhere. /emergency was linked from the
      // password-reset and resource-review screens but never existed as a route (404);
      // emergency guidance is /bystander, and Find Help (/help) is the resources directory.
      { source: "/emergency", destination: "/bystander", permanent: false },
      { source: "/resources", destination: "/help", permanent: false },
    ]
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
        ],
      },
    ]
  },
}

export default nextConfig
