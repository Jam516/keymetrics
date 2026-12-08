<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# keymetrics.world — Agent Guide

This repo powers **keymetrics.world**, Kofi's personal portfolio site for data-analysis projects, research/writing, and related work. It is a static-content Next.js site: projects and posts live in JSON files, pages render cards from that data, and card links point to external destinations.

Important correction: **do not assume every link points to `bundlebear.com`**. The current seed content includes BundleBear links, but Kofi plans to add many non-BundleBear projects and writing links. Treat `url` fields as arbitrary external URLs.

Use this file as the first stop for future coding agents working in the repo.

**/trends ("0xTrends").** For anything under `app/(trends)/`, `kit/` or `projects/`, read the "0xTrends" and "Ambition" sections of `CLAUDE.md` and `kit/CONVENTIONS.md` as well. To build a trend, use the `build-trend` skill.

## Repository map

```text
app/             Next.js App Router routes, layout, global CSS, icon
  (site)/        Portfolio routes (/, /projects, /writing) and their shell
  (trends)/      "0xTrends" routes (/kit, later /trends/*) and their shell
kit/             /trends design system: tokens (kit.css), site frame (site.css), palettes, components
  cli/           /trends commands: pnpm new | check | assets | ship (gate.mjs, tree.mjs)
  ci/            /trends CI: bundle budget, Playwright (axe, visual, links), Lighthouse
projects/        /trends projects, one folder each: projects/<slug>/
.claude/skills/  Skills: /trends pipeline (aim, crew, judge, trend-*, build-trend) and site skills
.claude/agents/  /trends specialist subagents used by /crew and /judge
components/      Site components and shadcn/base-ui component files
content/         JSON data for projects and writing
lib/             Typed content loading, sorting, and date formatting
docs/            Detailed design/build plan and historical lessons
public/images/   Static project screenshots/assets
```

Important files:

```text
app/layout.tsx                 Minimal root layout: <html>/<body>, default metadata, globals.css
app/(site)/layout.tsx          Portfolio shell: Inter + Fraunces fonts, nav, footer
app/(site)/page.tsx            Homepage: intro cell + interleaved project/writing feed
app/(site)/projects/page.tsx   Projects listing route
app/(site)/writing/page.tsx    Writing listing route
app/(trends)/layout.tsx        /trends shell: Inter + Fraunces, the site frame (SiteNav/Footer in kit CSS), kit/kit.css
app/(trends)/kit/page.tsx      /kit: living documentation of the /trends design system
app/globals.css                Tailwind v4 CSS-first theme tokens and global styles
app/icon.svg                   SVG globe favicon; no favicon.ico is intended
components/site-nav.tsx        Chester-style pill nav + social links
components/footer.tsx          Footer with globe emoji + Made by Kofi
components/card-shell.tsx      Shared card frame used by project/blog cards
components/project-card.tsx    Project card UI, screenshot frame, external link behavior
components/blog-card.tsx       Writing/blog card UI, excerpt/date display
components/ui/card.tsx         shadcn/base-ui card component adapted for project needs
components/ui/navigation-menu.tsx Installed but not used for the final pill nav
content/projects.json          Project entries; content updates happen here
content/blog.json              Writing/post entries; content updates happen here
content/README.md              Kofi-facing content editing workflow
lib/content.ts                 Project/post types, JSON imports, sorting, formatDate()
docs/keymetrics-site-plan.md   Full design spec, implementation plan, and lessons
```

## Product/UI conventions

The site deliberately imitates **[chester.how](https://chester.how)**:

- light-only design
- pill navigation
- card grid system
- Fraunces for display/title typography
- Inter for body/UI typography
- restrained neutral palette
- hover behavior inspired by Chester's site

Design changes need Kofi's sign-off. Bug fixes and content additions are fair game, but do not casually redesign the visual language, layout rhythm, font choices, navigation behavior, card system, or link behavior.

### Locked/high-signal design decisions

- Site name: `keymetrics.world`
- Routes: `/`, `/projects`, `/writing`
- Homepage: intro cell first, then projects + posts interleaved newest-first
- Projects page: project card grid
- Writing page: writing/blog card grid
- Theme: light-only; no `next-themes`, no dark-mode hotkey (also applies to /trends, confirmed by Kofi 2026-12-03)
- /trends look: keymetrics.world's own (Kofi, 2026-12-05; replaced the Instrument brand and its skins): the site's nav and footer, Inter + Fraunces, the writing pages' column and the reports' blue, in plain kit CSS (no Tailwind under `app/(trends)/`). SiteNav/Footer take a `classes` prop; their default rendering is the portfolio's, unchanged
- Fonts: Inter (`--font-sans`) + Fraunces (`--font-serif`) via `next/font/google`
- Tailwind: v4 CSS-first; tokens live in `app/globals.css` under `@theme inline`
- Content source: `content/*.json`, typed through `lib/content.ts`
- Project/post card destinations: external URLs, opened in a new tab — except hosted HTML reports, which open `/writing/<slug>` in the same tab
- Project screenshots: stored as plain images; card component adds frame/border/shadow
- Footer: globe emoji + `Made by Kofi`

For deeper rationale and historical deviations, read:

```text
docs/keymetrics-site-plan.md
```

Pay special attention to `Lesson (2026-07-04)` notes and later amendments; those supersede older plan text where they differ.

## Content model

Content is data, not code. Adding a project or writing item should not require touching React components.

### Projects

Projects live in:

```text
content/projects.json
```

Project shape, as typed in `lib/content.ts`:

```ts
type Project = {
  slug: string
  title: string
  url: string
  image: string
  imageAlt: string
  date: string // YYYY-MM-DD
}
```

For a new project:

1. Add a screenshot/image under `public/images/projects/`.
2. Add an object to `content/projects.json`.
3. Use `YYYY-MM-DD` for `date`; it controls newest-first ordering.
4. `url` can be any external URL, not just BundleBear.

### Writing/posts

Writing entries live in:

```text
content/blog.json
```

Post shape:

```ts
type BlogPost = {
  slug: string
  title: string
  date: string // YYYY-MM-DD
  excerpt: string
} & ({ url: string } | { report: string }) // exactly one
```

For a new post, add an object to `content/blog.json`. Posts with `report` point at a self-contained HTML file in `content/reports/`; they are statically generated at `/writing/<slug>` (`app/(site)/writing/[slug]/page.tsx`) and rendered through `components/report-frame.tsx`, a borderless auto-height `srcDoc` iframe that isolates the report's CSS/JS and passes in the site's Inter font. Their cards link internally (same tab, `→` icon, "Writing · Report" label). The `url` can point to BundleBear, a personal blog, a third-party publication, GitHub, Mirror, Substack, or any other external destination.

### Feed ordering

`lib/content.ts` exposes:

```ts
getProjects()
getPosts()
getHomeFeed()
formatDate()
```

All lists are sorted newest-first by ISO date string. `formatDate()` parses with UTC semantics so dates do not shift depending on the build machine timezone.

## Architecture notes

`app/(site)/layout.tsx` loads Inter and Fraunces and wraps portfolio routes with the shared page shell (route groups keep the portfolio and /trends fonts separate, so neither preloads the other's):

```text
mx-auto w-full max-w-screen-sm px-8 font-sans md:max-w-screen-md lg:max-w-screen-lg xl:max-w-screen-2xl
```

`SiteNav` is a hand-composed plain `<nav>` because the base-ui `navigation-menu` portal behavior fought the desired pill design. Do not replace it with shadcn navigation primitives unless Kofi explicitly asks for a redesign.

Cards are composed around `CardShell`:

- `ProjectCard` handles image-backed project cards.
- `BlogCard` handles writing cards with title/date/excerpt.
- Both should keep external-link behavior: `target="_blank" rel="noreferrer"`.

## Next.js / Tailwind / shadcn rules

This project uses **Next.js 16.2.6**, React 19, Tailwind v4, and shadcn/base-ui components.

Before changing Next-specific behavior — fonts, metadata, icons, images, layouts, app routes — inspect the bundled docs in:

```text
node_modules/next/dist/docs/
```

Tailwind v4 notes:

- no `tailwind.config.js`
- theme tokens live in `app/globals.css`
- prefer existing tokens/classes over introducing one-off CSS

shadcn/base-ui notes:

- This project uses the base-ui flavor/style.
- Use the shadcn CLI to add new shadcn components:

```bash
pnpm dlx shadcn@latest add <component>
```

- Then edit the installed component if needed.
- base-ui components use `render`, not Radix-style `asChild`.
- Prefer `cn()` for conditional classes.
- Prefer `gap-*` over `space-y-*`.
- Prefer `size-*` for equal width/height.
- Do not put size classes directly on icons unless the local component pattern already does so.

## Local development

Install dependencies:

```bash
pnpm install
```

Run dev server:

```bash
pnpm dev
```

Open:

```text
http://localhost:3000
```

This is a Windows machine, but Hermes terminal commands run through Git Bash/MSYS. Use POSIX shell syntax in terminal calls. Do not put bash-specific commands into npm scripts; package scripts should stay portable.

## Verification

Quality gates for every meaningful change:

```bash
pnpm typecheck
pnpm lint
pnpm build
```

Expected build behavior: all three routes should emit as static content:

```text
/
/projects
/writing
```

For content-only changes, at minimum run:

```bash
pnpm typecheck
```

Prefer the full three-command gate before committing if components, layout, styling, metadata, images, or route behavior changed.

If a dev server is used for visual QA, the terminal and browser console should stay warning-free.

## Deployment and git

Local path:

```text
C:\Users\kufuo\Documents\Claude Projects\keymetrics-hub\keymetrics
```

Git Bash/MSYS path:

```text
/c/Users/kufuo/Documents/Claude Projects/keymetrics-hub/keymetrics
```

Git remote observed for this repo:

```text
https://github.com/Jam516/keymetrics.git
```

Current primary branch observed when this guide was expanded:

```text
master
```

Before making changes:

```bash
git status --short
git branch --show-current
```

Use conventional commits where practical, e.g.:

```text
docs: expand agent guide
content: add portfolio project
fix: correct external link copy
```

## Common tasks

### Add a project

1. Read `content/README.md`.
2. Add screenshot/image under `public/images/projects/`.
3. Add the project object to `content/projects.json`.
4. Ensure `url` points to the correct external destination; it does not need to be BundleBear.
5. Run `pnpm typecheck`; prefer `pnpm lint && pnpm build` too.

### Add a writing item

1. Read `content/README.md`.
2. Add a post object to `content/blog.json`.
3. Use a concise excerpt.
4. Ensure `url` points to the actual external publication/destination.
5. Run `pnpm typecheck`; prefer full verification before committing.

### Change layout or styling

1. Read `docs/keymetrics-site-plan.md` first.
2. Confirm the requested change does not violate a locked design decision.
3. If it is a visual redesign or changes the chester.how-inspired system, get Kofi's sign-off.
4. Verify Next/Tailwind/shadcn API details from local docs/source when needed.
5. Run `pnpm typecheck`, `pnpm lint`, and `pnpm build`.

## Safety and hygiene

- Do not commit `.next/`, `node_modules/`, `tsconfig.tsbuildinfo`, local env files, or generated caches.
- Do not add secrets to content JSON or docs.
- Do not assume content links all go to one domain.
- Keep content updates in JSON whenever possible.
- Keep `app/icon.svg` as the favicon source unless Kofi requests otherwise.
- Do not reintroduce `next-themes` or dark mode without explicit approval.
- Preserve external link behavior unless explicitly asked to change it.

## Common pitfalls

1. **Repeating the old BundleBear assumption.** BundleBear is only one current destination; future projects/posts can link anywhere.
2. **Skipping the design plan.** `docs/keymetrics-site-plan.md` contains locked decisions and build lessons that prevent repeated mistakes.
3. **Using old Next.js assumptions.** Next 16 differs from older versions; check local docs/source before changing app APIs.
4. **Adding content through components.** Content belongs in `content/projects.json` and `content/blog.json`.
5. **Accidentally redesigning the site.** The chester.how-inspired design is intentional and should remain stable unless Kofi signs off.
6. **Using `asChild` with base-ui shadcn components.** Use `render` patterns for base-ui primitives.

## Verification checklist

- [ ] Read this `AGENTS.md` before changing the repo.
- [ ] For content updates, read `content/README.md`.
- [ ] For design/layout changes, read `docs/keymetrics-site-plan.md`.
- [ ] Confirmed `git status --short` before edits.
- [ ] Kept arbitrary external URLs supported; did not hardcode BundleBear assumptions.
- [ ] Ran the appropriate verification commands.
- [ ] Checked the final diff before committing.
