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
  // kit/project/load.ts reads projects/<dir>/project.json under
  // process.cwd(), so the tracer pulls in the whole projects/ tree. Raw data
  // (gitignored; street-ticker's is 5.5 GB plus 33 MB of local district files) and
  // analysis scripts never run in a function: keep them out of every bundle.
  // Remote lookups read their partitions from the data host on deployments.
  outputFileTracingExcludes: {
    "*": ["./projects/*/data/raw/**", "./projects/*/analysis/**", "./kit/ci/specs/__screenshots__/**"],
  },
}

export default nextConfig
