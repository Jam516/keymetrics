# Editing content

Content updates only require editing the JSON files described below.

## Add a project

1. Drop a screenshot into `public/images/projects/`.
2. Add an object to `content/projects.json` with:
   - `slug`
   - `title`
   - `url`
   - `image`
   - `imageAlt`
   - `date`

Use `YYYY-MM-DD` for `date`; it determines the home feed order.

## Add a post

Add an object to `content/blog.json` with `slug`, `title`, `date`, `excerpt`,
and one of:

- `url` — an external link; the card opens it in a new tab.
- `report` — the file name of a self-contained HTML report in
  `content/reports/` (e.g. `"report": "my-report.html"`). It is hosted on the
  site at `/writing/<slug>`, shown inside the site nav/footer in an iframe that
  sizes itself to the report. The report keeps its own CSS and scripts; it gets
  the site's Inter font through `var(--font-sans)` if it uses that variable.

Nothing else is needed. Run `pnpm typecheck` to catch malformed entries.
