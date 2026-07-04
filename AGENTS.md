<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# keymetrics.world

Kofi's portfolio site: data-analysis projects + blog posts, all linking out to
bundlebear.com. Three static routes — `/`, `/projects`, `/writing`. The design
deliberately **imitates [chester.how](https://chester.how)** (pill nav, card system,
Fraunces + Inter, hover behavior). Built 2026-07-04; full design spec, locked decisions,
and build lessons live in `docs/` (see below).

## Rules that override your defaults

1. **Design changes need Kofi's sign-off.** The chester.how look and the decisions in
   `docs/keymetrics-site-plan.md` §1 are locked (light-only, grid shapes, fonts, copy,
   link behavior). Bug fixes and new content are fair game; visual redesigns are not.
2. **Next 16.2.6**: verify any Next-specific API (fonts, metadata, icons, images,
   layouts) against `node_modules/next/dist/docs/01-app/` before writing code.
3. **Tailwind v4, CSS-first**: no `tailwind.config.js`. Theme tokens live in
   `app/globals.css` under `@theme inline` (that's where `--font-sans`, `--font-serif`,
   and `--shadow-skeuo` are defined).
4. **shadcn is base-ui flavored** (style `base-mira`): swap rendered elements with the
   `render` prop, **never `asChild`**. Add components via the CLI
   (`pnpm dlx shadcn@latest add <name>`), then edit the installed file — don't
   hand-roll. Follow `.claude/skills/shadcn` rules: `cn()` for conditional classes,
   `gap-*` not `space-y-*`, `size-8` not `h-8 w-8`, no size classes on icons.
5. **Package manager is pnpm.** Windows machine — no bash-isms in npm scripts.
6. **Quality gates for every change**: `pnpm typecheck`, `pnpm lint`, `pnpm build`
   (all three routes must emit as static). Dev server + browser console must stay
   warning-free.
7. **Content is data, not code.** Projects/posts are objects in `content/*.json`,
   typed by `lib/content.ts`. Adding content must never require touching components.
   See `.claude/skills/content-update` (or `content/README.md`) for the procedure.

## Architecture in one paragraph

`app/layout.tsx` loads Inter (`--font-sans`) + Fraunces (`--font-serif`) via
`next/font/google` and wraps everything in chester's `max-w-screen-*` container with
`SiteNav` (plain `<nav>` + links — base-ui navigation-menu primitives were deliberately
NOT used; their portal fights the pill design) and `Footer` (ASCII globe). Pages map
`lib/content.ts` loaders (`getHomeFeed` / `getProjects` / `getPosts`, newest-first,
UTC-safe `formatDate`) onto `ProjectCard` / `BlogCard`, both composed from
`CardShell` (gray-98 shell, muted label, ↗ arrow, whole card links out in a new tab
with `cursor-alias`). Favicon is `app/icon.svg`; there is deliberately no
`favicon.ico`.

## Deep reference (read when relevant, don't load blindly)

- `docs/keymetrics-site-plan.md` — full design spec extracted from chester.how,
  step-by-step build plan, testing protocol, and **"Lesson (2026-07-04)" annotations
  marking every place reality forced a deviation** (read those before repeating a step).
- `docs/keymetrics-todo.md` — the build run's tracker: per-task commits, gate results,
  and hard-won ops learnings (headless-Chrome gotchas, Codex sandbox quirks, etc.).
- `content/README.md` — Kofi-facing content editing workflow.
