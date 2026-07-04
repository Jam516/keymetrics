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

Add an object to `content/blog.json` with `slug`, `title`, `url`, `date`, and
`excerpt`.

Nothing else is needed. Run `pnpm typecheck` to catch malformed entries.
