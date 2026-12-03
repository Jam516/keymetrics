// Writes the partitioned Lookup demo files from kit/demo/lookup-rent.ts:
//   public/kit-data/lookup/rent-index.json   the match index (key, name, partition)
//   public/kit-data/lookup/rent/inner.json   rows in ONS Inner London
//   public/kit-data/lookup/rent/outer.json   rows in ONS Outer London
//
// Run from the repo root (Node 22.6+):
//   node --experimental-strip-types --no-warnings kit/demo/scripts/build-lookup-partitions.mjs
//
// The resolve hook below maps the app's "@/…" alias and extensionless
// imports to .ts files, so this script reads the same module the pages do.
import { mkdir, writeFile } from "node:fs/promises"
import { register } from "node:module"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const root = process.cwd()
const hook = `
const root = ${JSON.stringify(pathToFileURL(root + "/").href)};
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) spec = new URL(spec.slice(2), root).href;
  if ((spec.startsWith("file:") || spec.startsWith(".")) && !/\\.[cm]?[jt]s$/.test(spec)) {
    try { return await next(spec + ".ts", ctx) } catch {}
  }
  return next(spec, ctx);
}`
register(`data:text/javascript,${encodeURIComponent(hook)}`)

const { rentLookup } = await import(pathToFileURL(join(root, "kit/demo/lookup-rent.ts")).href)

const partitions = ["inner", "outer"]
const out = join(root, "public/kit-data/lookup")
await mkdir(join(out, "rent"), { recursive: true })

const index = {
  v: 1,
  partitions,
  total: rentLookup.rows.length,
  entries: rentLookup.rows.map((r) => [r.key, r.name, partitions.indexOf(r.part)]),
}
await writeFile(join(out, "rent-index.json"), JSON.stringify(index))

for (const part of partitions) {
  const rows = Object.fromEntries(
    rentLookup.rows
      .filter((r) => r.part === part)
      .map((r) => {
        const row = { ...r }
        delete row.part
        return [r.key, row]
      })
  )
  await writeFile(join(out, "rent", `${part}.json`), JSON.stringify({ v: 1, partition: part, rows }))
  console.log(`${part}: ${Object.keys(rows).length} rows`)
}
console.log(`index: ${index.entries.length} entries`)
