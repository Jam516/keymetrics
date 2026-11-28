import { readFile } from "node:fs/promises"
import path from "node:path"

const reportsDir = path.join(process.cwd(), "content", "reports")

/**
 * Reads a report from `content/reports/` at build time and prepares it to be
 * shown inside the site's iframe: links open in a new tab, the background is
 * transparent, and the document never scrolls on its own (the iframe grows to
 * fit it instead).
 */
export async function loadReportHtml(file: string): Promise<string> {
  const resolved = path.resolve(reportsDir, file)
  if (!resolved.startsWith(reportsDir + path.sep)) {
    throw new Error(`Report path escapes content/reports: ${file}`)
  }

  const html = await readFile(resolved, "utf8")
  // Phone-width guards: wide tables scroll sideways instead of being clipped,
  // and viewBox charts keep their aspect ratio instead of a fixed height.
  const injected = `<base target="_blank"><style>html{overflow:hidden!important;background:transparent!important}@media (max-width:640px){table{display:block;overflow-x:auto}svg[viewBox]{height:auto}}</style>`

  return /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, (head) => `${head}${injected}`)
    : `${injected}${html}`
}
