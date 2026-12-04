/**
 * Entry for `pnpm test` (`node --test kit/cli/test/`). Node 22 resolves a
 * directory argument to this file rather than searching it for tests, so
 * this imports every *.test.mjs here; node:test runs them all in this one
 * process. (If the script becomes `node --test "kit/cli/test/*.test.mjs"`,
 * this file is no longer needed.)
 */
import { readdirSync } from "node:fs"

const here = new URL("./", import.meta.url)
for (const f of readdirSync(here).filter((f) => f.endsWith(".test.mjs")).sort())
  await import(new URL(f, here).href)
