import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
  // The Lookup template's remote-mode demo reads its fixture's partition
  // files at request time (local file:// mode, results render on demand), so
  // the serverless functions need them on disk.
  outputFileTracingIncludes: {
    "/kit/templates/lookup/remote/**": ["./kit/demo/street-ticker/**/*.json"],
  },
}

export default nextConfig
