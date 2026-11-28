import { readFile } from "node:fs/promises"
import path from "node:path"

const reportsDir = path.join(process.cwd(), "content", "reports")

// Tailwind v4 neutral palette, matching the site's classes.
const neutral = {
  50: "oklch(98.5% 0 0)",
  200: "oklch(92.2% 0 0)",
  300: "oklch(87% 0 0)",
  400: "oklch(70.8% 0 0)",
  700: "oklch(37.1% 0 0)",
  900: "oklch(20.5% 0 0)",
}

/** Goes first in <head>: behaviour the report's own CSS may build on. */
const headStart = `<base target="_blank">`

/**
 * Goes last in <head> so it wins over the report's own styles. It restyles
 * type, text colours, links and panels to match the site; chart colours and
 * layout stay the report's own. `--font-sans` / `--font-serif` are set on the
 * iframe's root by ReportFrame.
 */
const siteTheme = `<style data-site-theme>
:root {
  --foreground: ${neutral[900]};
  --muted-foreground: ${neutral[400]};
  --border: ${neutral[200]};
}
html { overflow: hidden !important; background: transparent !important; }
body {
  color: ${neutral[700]};
  font-family: var(--font-sans), ui-sans-serif, system-ui, sans-serif;
  font-size: 16px;
  line-height: 1.625;
  letter-spacing: -0.025em;
  -webkit-font-smoothing: antialiased;
}
h1, h2, h3 {
  font-family: var(--font-serif), ui-serif, Georgia, serif;
  font-weight: 300;
  font-optical-sizing: auto;
  letter-spacing: normal;
  color: ${neutral[900]};
}
h1 { font-size: clamp(2.25rem, 6vw, 3rem); line-height: 1.1; margin: 0 0 0.75rem; }
h2 { font-size: 1.75rem; line-height: 1.2; margin: 3rem 0 0.75rem; }
h3 { font-size: 1.375rem; line-height: 1.3; }
a {
  color: ${neutral[900]};
  text-decoration: underline;
  text-decoration-color: ${neutral[300]};
  text-underline-offset: 3px;
  transition: text-decoration-color 150ms;
}
a:hover { text-decoration-color: currentColor; }
figure, table {
  background: ${neutral[50]};
  border-radius: 0.5rem;
}
figure { padding: 1.25rem; margin-bottom: 1.5rem; }
table { border-collapse: separate; border-spacing: 0; overflow: hidden; margin-bottom: 1rem; }
th:first-child, td:first-child { padding-left: 1rem; }
th:last-child, td:last-child { padding-right: 1rem; }
tbody tr:last-child td { border-bottom: 0; }
th { color: ${neutral[400]}; }
@media (max-width: 640px) {
  /* Wide tables scroll sideways; viewBox charts keep their aspect ratio. */
  table { display: block; overflow-x: auto; }
  svg[viewBox] { height: auto; }
  figure { padding: 0.75rem; }
}
</style>`

/**
 * Reads a report from `content/reports/` at build time and prepares it for
 * the site's iframe: links open in a new tab, the site theme is layered over
 * the report's styles, and the document never scrolls on its own (the iframe
 * grows to fit it instead).
 */
export async function loadReportHtml(file: string): Promise<string> {
  const resolved = path.resolve(reportsDir, file)
  if (!resolved.startsWith(reportsDir + path.sep)) {
    throw new Error(`Report path escapes content/reports: ${file}`)
  }

  let html = await readFile(resolved, "utf8")

  html = /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, (head) => `${head}${headStart}`)
    : `${headStart}${html}`

  return /<\/head>/i.test(html)
    ? html.replace(/<\/head>/i, `${siteTheme}</head>`)
    : html.replace(/<body[^>]*>/i, (body) => `${siteTheme}${body}`)
}
