# keymetrics.world — Implementation Plan

**Date:** 2026-07-04
**Repo:** `C:\Users\kufuo\Documents\Claude Projects\keymetrics-hub\keymetrics`
**Status:** ✅ BUILT 2026-07-04 (factory run, HEAD `1e118b1`; tracker with per-task results: `keymetrics-todo.md`). Plan retained as reference; **"Lesson (2026-07-04)" notes below record where the build had to deviate** — follow the lessons, not the original text, on any re-run.

---

## 1. Context summary

### What we're building

keymetrics.world is Kofi's portfolio site presenting his data-analysis projects and blog
posts. The design **imitates [chester.how](https://chester.how)** — its pill navigation,
card components, typography (Fraunces + Inter), hover animations, and overall layout —
with deliberate deviations listed below. Three pages: **home (`/`)**, **`/projects`**,
**`/writing`**. All card destinations are external links (bundlebear.com and blog posts
hosted there); this site hosts no article content itself.

### Current repo state

A nearly-empty starter. Relevant facts:

- **Next.js 16.2.6** (App Router, RSC), React 19.2.4, TypeScript, **Tailwind v4**
  (CSS-first config — no `tailwind.config.js`; theme tokens go in `app/globals.css`
  via `@theme`), **pnpm** (`pnpm-lock.yaml` present).
- **shadcn/ui** configured (`components.json`, style `base-mira`, **base-ui primitives,
  not Radix** — components use a `render` prop instead of `asChild`). Only `button` is
  installed. Icon library: `lucide-react`.
- `app/layout.tsx` loads Geist fonts and wraps children in a `ThemeProvider`
  (next-themes + a "press d for dark mode" hotkey) — all of this gets replaced/removed.
- `app/globals.css` is just `@import "tailwindcss";`.
- ⚠️ **`AGENTS.md` warns this Next.js version has breaking changes vs. training data.
  Before writing any Next-specific code (fonts, metadata, icons, images, layouts), read
  the bundled docs in `node_modules/next/dist/docs/01-app/`.** Do not assume Next 13/14/15
  conventions hold.
- The repo is **not a git repository**. Initialize git first (step 0) so work is reviewable.
- A project-local **shadcn skill** exists at `.claude/skills/shadcn` — follow its rules
  (use the CLI to add components, `cn()` for conditional classes, `gap-*` not `space-y-*`,
  `size-*` for equal dims, no manual `dark:` overrides, icons without size classes, etc.).

### Decisions locked in with Kofi (interview, 2026-07-04)

| Topic | Decision |
|---|---|
| Content format | **JSON**: `content/projects.json` + `content/blog.json`, imported directly with TS checking. No YAML, no new deps. |
| Homepage grid | **Strict two-column** on desktop (no chester-style randomized sizes). H1 intro occupies the first cell of the first row. Cards are **2:1 aspect** on desktop, square on mobile (single column). |
| /projects grid | **Two-column**, same 2:1 cards as homepage. |
| /writing grid | **Four-column square grid** (chester-faithful: `1 → 2 → 3 → 4` columns as viewport widens). |
| Homepage feed | **All content (projects + posts) interleaved, newest first.** No featured flags. |
| Project card images | **CSS frame**: store a *plain* screenshot; the card component renders the gray98 background, rounded frame and shadow. (chester bakes these into the PNG — we deliberately don't.) |
| Dark mode | **Light-only.** Strip next-themes / ThemeProvider / "d" hotkey. |
| Nav pill items | **Home · Projects · Writing** (no Reading, Hobbies). Top-right: **GitHub → https://github.com/Jam516**, **Twitter → https://x.com/0xKofi**. No CV. |
| Link behavior | Card + social links open in a **new tab** (`target="_blank" rel="noreferrer"`), keep chester's `cursor-alias`. |
| Footer | **ASCII-art globe** (real text in a `<pre>`) above **"Made by Kofi"** (replaces chester's leaf + "Planted by Chester"). |
| Favicon | **Simplified SVG globe** (`app/icon.svg`) designed to stay legible at 16px — not the full ASCII block shrunk down. |
| Fonts | **Fraunces** for H1s/card titles (serif), **Inter** for everything else — via `next/font/google`. Local fallback TTFs exist at `C:\Users\kufuo\Music\Fraunces` and `C:\Users\kufuo\Music\Inter` if the Google import fails. |
| Page intros | Short draft subtitles under the big lowercase titles (drafts in §6; Kofi edits later). |
| H1 copy | "Welcome to keymetrics.world, a data-driven exploration of how things work" |
| No equivalents | Chester's image cards, hobby cards, reading cards — **not needed**. |

**Amendments after Kofi's live review (2026-07-05) — these supersede the rows above:**

| Topic | Amended decision |
|---|---|
| Mobile card heights | Cards are NOT square on mobile. Project cards stay **2:1 at every breakpoint** (screenshot top-anchored at `top-8`, bottom bleeds off — only the top of the screenshot shows). Blog cards are **auto-height on mobile** (hug their content; no blank space above the bottom-anchored text), fixed-aspect from `sm` up. |
| Screenshot border | The CSS frame includes a **4px `#E4E2E1` border** (`border-4 border-[#E4E2E1]`) around the screenshot — a warm light-gray outline (Kofi's pick, 2026-07-05, over the near-black chester bakes into his PNGs). |
| Page H1 weight | Home intro H1 and the "projects."/"writing." titles use **Fraunces `font-light` (300) with automatic optical sizing** (no `font-optical-sizing` override). Kofi compared normal/light × optical-sizing on/off live (2026-07-05) and picked this: chester's display-cut look, one weight step heavier than his extralight listing titles. Card titles also `font-light`. |
| Cursor | `cursor-alias` on **GitHub/Twitter social links only**. Cards use the regular pointer (default `<a>` cursor). |
| Footer | **🌐 emoji** (text-3xl, `aria-hidden`, `select-none`) above "Made by Kofi" — the ASCII-art globe was cut. |

### Reference design spec (extracted live from chester.how, 2026-07-04)

These are the actual computed classes/styles from the live site. Use them as the target;
adapt values where our decisions differ. A condensed cheat-sheet is in §7.

- **Page shell:** `main.mx-auto w-full max-w-screen-sm px-8 font-sans md:max-w-screen-md lg:max-w-screen-lg xl:max-w-screen-2xl`.
- **Nav row:** `pointer-events-none sticky top-0 isolate z-10 flex items-center justify-center py-4 px-1 md:justify-between` — pill centered on mobile, left-aligned with socials right on `md+`. Socials container: `hidden md:flex`.
- **Nav pill:** `pointer-events-auto relative flex rounded-lg border border-neutral-200 bg-white/70 p-1 shadow-md backdrop-blur-md`. Items: `rounded py-1 px-2 text-sm tracking-tight transition-colors hover:text-neutral-900 focus-visible:ring-4 focus-visible:ring-blue-200`; active item `text-neutral-900`, others `text-neutral-400`.
- **Sliding highlight:** first child of the pill — `absolute left-0 -z-10 h-7 rounded bg-neutral-200 transition-[width,transform,opacity]` — a div that slides/resizes under the hovered item and rests under the active one.
- **Grid (chester home/writing):** `grid grid-cols-1 sm:grid-flow-row-dense sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`; each cell `aspect-square px-1 pb-2` (the `px-1 pb-2` *is* the gutter system — the grid itself has no `gap`).
- **Intro cell (home):** transparent (no card bg), inner `h-full w-full p-4 sm:p-8`; H1 `font-serif text-2xl font-light !leading-tight text-neutral-400 sm:text-3xl lg:text-4xl`, with key words wrapped in darker (`text-neutral-900`-ish) spans/links.
- **Card shell:** `group h-full w-full overflow-hidden rounded-lg bg-neutral-50 transition-colors focus-within:bg-neutral-100 hover:bg-neutral-100`. (`bg-neutral-50` = `#FAFAFA` = the "gray98" Kofi asked for.)
- **Card header row:** `flex items-center justify-between pl-4 pr-2 pt-2 text-sm tracking-tight text-neutral-400`; label text like `Projects · Design Spells` / `Writing · Blog`.
- **Card arrow icon:** an `<a>`: `flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-alias group-hover:bg-white group-hover:text-neutral-900 group-hover:shadow-skeuo group-focus-within:bg-white ... focus-visible:ring-4 focus-visible:ring-blue-200` containing an ↗ arrow (use lucide `ArrowUpRight`). `shadow-skeuo` is a custom shadow token — approximate with something like `0 1px 2px rgb(0 0 0 / 0.10), 0 2px 6px rgb(0 0 0 / 0.08)` and tune by eye against the live site.
- **Project (image) card body:** `div.relative.isolate.h-full.w-full` > header + `a.block h-full w-full` > `img.absolute -z-10 h-full w-full cursor-alias object-contain transition-transform group-hover:scale-105`. The header floats above the image; image zooms to 105% on hover.
- **Blog card body:** `a.cursor-alias.p-5` > `h3.font-serif text-3xl font-light` + `span.mt-2 mb-4 block text-sm tracking-tight text-neutral-400` (date) + `p.leading-relaxed tracking-tight text-neutral-700 line-clamp-3 md:line-clamp-4` (excerpt).
- **Listing page titles:** lowercase with a period ("projects.", "writing.") — Fraunces, computed 96px / weight 200 on desktop (`text-8xl font-extralight` territory; scale down on mobile, e.g. `text-6xl md:text-8xl`). Subtitle paragraph below in muted gray, constrained width.
- **Fonts:** the live site uses `next/font` Inter + Fraunces. Card titles use Fraunces `font-light` (300); big titles ~200. Fraunces on Google Fonts is a variable font with `opsz`, `SOFT`, `WONK` axes.
- **Footer:** `flex justify-center pt-36 pb-20` containing a small image + "Planted by Chester" in small muted text. Ours: ASCII globe `<pre>` + "Made by Kofi".
- **Transitions:** everything uses Tailwind's default 150ms ease transitions (`transition-colors`, `transition-transform`).

---

## 2. Ground rules for the implementer

1. **Read `node_modules/next/dist/docs/01-app/` before each Next-specific step.** At
   minimum: layouts/pages, `next/font`, metadata & app icons, `next/image`. The repo's
   `AGENTS.md` exists because this Next version broke conventions — verify, don't recall.
2. **Use the shadcn CLI, don't hand-roll components** (per Kofi's instruction). Workflow
   per component: `pnpm dlx shadcn@latest docs <component>` → fetch/read the doc URLs →
   `pnpm dlx shadcn@latest add <component>` → then **edit the installed file** in
   `components/ui/` to match the chester design. This project is **base-ui** flavored:
   use the `render` prop (not `asChild`) when swapping the rendered element.
3. **Package manager is pnpm** (`pnpm dlx`, `pnpm add`, `pnpm remove`). Windows machine —
   prefer forward-slash-safe tooling, no bash-isms in npm scripts.
4. Follow the shadcn skill's styling rules: `cn()` for conditional classes, `flex gap-*`
   (never `space-y-*`), `size-8` (never `h-8 w-8`), no icon size classes inside
   components, semantic composition.
5. Quality gates after **every** step: `pnpm typecheck` and `pnpm lint` pass. `pnpm dev`
   stays warning-free in the terminal and browser console.

---

## 3. Step-by-step checklist

Work the steps in order; each lists **Do** and **Expected outcome** (the gate you must
pass before moving on).

### Step 0 — Setup, git, required reading

**Do:**
- [ ] `git init` in the repo, commit the pristine starter as the first commit.
- [ ] `pnpm install`, then `pnpm dev` — confirm the starter page renders at `http://localhost:3000`.
- [ ] Read `AGENTS.md`, then skim `node_modules/next/dist/docs/01-app/` guides for:
      layouts & pages, fonts, metadata/app-icons, images.

**Expected outcome:** Dev server runs clean. You can state (from the bundled docs, not
memory) how Next 16 wants fonts loaded, how `app/icon.svg` works, and any `next/image`
changes. Baseline commit exists.

### Step 1 — Fonts (Inter + Fraunces)

**Do:**
- [ ] In `app/layout.tsx`, replace `Geist`/`Geist_Mono` with:
  - `Inter` → CSS variable `--font-sans`, `subsets: ["latin"]`.
  - `Fraunces` → CSS variable `--font-serif`, `subsets: ["latin"]`,
    `axes: ["SOFT", "WONK", "opsz"]` (variable font; weight range comes free).
    Verify the exact `next/font/google` API against the bundled docs first.
- [ ] In `app/globals.css`, register the families for Tailwind v4 utilities, e.g.:
  ```css
  @theme inline {
    --font-sans: var(--font-sans), ui-sans-serif, system-ui, sans-serif;
    --font-serif: var(--font-serif), ui-serif, Georgia, serif;
    --shadow-skeuo: 0 1px 2px rgb(0 0 0 / 0.10), 0 2px 6px rgb(0 0 0 / 0.08);
  }
  ```
  (Check the Tailwind v4 `@theme` pattern; this also creates the `shadow-skeuo` utility.)
- [ ] **Fallback only if Google Fonts fails at build time** (offline/blocked): copy the
      variable TTFs from `C:\Users\kufuo\Music\Fraunces` and `C:\Users\kufuo\Music\Inter`
      into `app/fonts/` and switch to `next/font/local`. Note both are OFL-licensed —
      copying into the repo is fine.

**Expected outcome:** `pnpm typecheck` + `pnpm lint` pass. In the browser, a test
element with `font-serif` shows Fraunces in DevTools' computed font-family
(`__Fraunces_...`), and body text shows Inter. No FOUT flash on reload.

### Step 2 — Remove dark mode (light-only site)

**Do:**
- [ ] Remove `<ThemeProvider>` from `app/layout.tsx`.
- [ ] Delete `components/theme-provider.tsx` (this also removes the "press d" hotkey).
- [ ] `pnpm remove next-themes`. **Lesson (2026-07-04):** if `package.json` was already
      hand-edited to drop the dep, `pnpm remove` errors — run plain `pnpm install` to
      sync the lockfile/node_modules instead. Also remove `suppressHydrationWarning`
      from `<html>` — it only existed for next-themes.

**Expected outcome:** Build passes; pressing `d` no longer flips themes; no
`next-themes` in `package.json`.

### Step 3 — Content layer (`/content` + typed loader)

**Do:**
- [ ] Create `content/projects.json` and `content/blog.json` with the exact initial
      content from §6 (Appendix A).
- [ ] Create `lib/content.ts`:
  - Types:
    ```ts
    type Project = { slug: string; title: string; url: string;
                     image: string; imageAlt: string; date: string } // date: YYYY-MM-DD
    type BlogPost = { slug: string; title: string; url: string;
                      date: string; excerpt: string }
    type FeedItem = ({ kind: "project" } & Project) | ({ kind: "post" } & BlogPost)
    ```
  - `getProjects()` / `getPosts()` — import the JSON (Next supports JSON imports), each
    sorted newest-first. **Lesson (2026-07-04):** `satisfies` on a JSON *import binding*
    isn't reliable — use an explicit annotation instead (`const posts: BlogPost[] =
    postsJson`); it gives the identical missing/misspelled-key error and passed the
    typo drill. `resolveJsonModule` was already on in this repo's tsconfig.
  - `getHomeFeed(): FeedItem[]` — both lists merged, sorted by `date` descending.
  - `formatDate(iso: string)` → `"December 28, 2025"` style. Parse as UTC and format
    with `timeZone: "UTC"` so the date never shifts a day depending on build machine TZ.
- [ ] Editing workflow this enables (document it in a short `content/README.md`):
      *new project* = drop screenshot in `public/images/projects/`, add an object to
      `projects.json`; *new post* = add an object to `blog.json`. Nothing else.

**Expected outcome:** `pnpm typecheck` passes; a deliberate typo in a JSON key
(temporarily) produces a type error — proving the safety net works — then revert it.

### Step 4 — Add shadcn base components

**Do:**
- [ ] `pnpm dlx shadcn@latest docs card navigation-menu` → fetch and read the returned
      doc/example URLs (base-ui variants).
- [ ] `pnpm dlx shadcn@latest add card navigation-menu`.
- [ ] Review the added files in `components/ui/` per the skill's review rules (correct
      imports, base-ui `render` prop patterns, lucide icons).

**Expected outcome:** `components/ui/card.tsx` and `components/ui/navigation-menu.tsx`
exist and lint/typecheck clean. These are the raw material for steps 5–6 — the site
components are built by **editing/composing these**, not from scratch.

**Lesson (2026-07-04):** the base-ui `navigation-menu` primitives turned out to be the
wrong raw material for the pill (see step 5) — on a re-run, skip installing
`navigation-menu` and only add `card`. Useful card facts: the installed `Card` ships
`rounded-lg bg-card ring-1 ring-foreground/10` (strip the ring for the chester look) and
sets `text-xs/relaxed` on the shell — add `text-base` back or the blog excerpt shrinks.

### Step 5 — `SiteNav` (edit shadcn navigation-menu into the chester pill)

**Do:**
- [ ] Create `components/site-nav.tsx` (client component — it needs `usePathname` +
      hover state), restyled to the chester spec (§1): sticky wrapper row, blurred
      white pill, items **Home / Projects / Writing** → `/`, `/projects`, `/writing`.
      **Lesson (2026-07-04):** build this as a **plain `<nav>` + `next/link`**, NOT from
      the base-ui navigation-menu primitives — their always-mounted popup
      portal/positioner and `NavigationMenuLink`'s baked-in hover/focus styles fight the
      pill design. Also: a route-change hover reset via setState-in-useEffect fails
      `react-hooks/set-state-in-effect` lint — use the render-time previous-pathname
      pattern instead.
- [ ] Implement the **sliding highlight**: absolutely-positioned `-z-10 h-7 rounded
      bg-neutral-200 transition-[width,transform,opacity]` div inside the pill. Measure
      each link's `offsetLeft`/`offsetWidth` via refs; position it under the hovered
      item, falling back to the active route's item on mouse-leave. Active link text
      `text-neutral-900`, inactive `text-neutral-400 hover:text-neutral-900`.
- [ ] Right side: GitHub + Twitter text links (`hidden md:flex`, `text-sm tracking-tight
      text-neutral-400 hover:text-neutral-900`), `target="_blank" rel="noreferrer"`.
- [ ] Render `SiteNav` from `app/layout.tsx` inside the shared page shell (see step 7's
      container) so it appears on all pages.

**Expected outcome:** On all three routes the pill shows, the correct item is dark with
the gray highlight resting under it, hovering another item slides the highlight over
smoothly, and mouse-leave returns it to the active item. At `<768px` the pill is
centered and socials are hidden. Keyboard `Tab` shows the blue focus ring on items.

### Step 6 — Card components (edit shadcn card)

Build three components by restyling the installed `card.tsx` primitives (keep the
`CardHeader`-style composition; strip default borders/padding where the chester look
requires):

- [ ] **`components/card-shell.tsx`** — the common wrapper: chester's card shell + header
      row (§1 spec): muted label top-left (e.g. `Projects · BundleBear`,
      `Writing · Blog`), `ArrowUpRight` icon link top-right inside a `size-8
      rounded-full` that gains `bg-white text-neutral-900 shadow-skeuo` on group-hover /
      focus-within. Whole card is one link destination (header icon and body link to the
      same external URL, both `target="_blank" rel="noreferrer"`, `cursor-alias`).
- [ ] **`components/project-card.tsx`** — CardShell + the **CSS-framed screenshot**
      (this is our deviation from chester's baked PNGs): card bg is already gray98
      (`bg-neutral-50`); render the screenshot via `next/image` inside an inset wrapper,
      e.g. centered, `w-[82%]`, `rounded-xl` (curved border), `shadow-xl`-ish, top edge
      cropped feel like chester's (image can bleed off the bottom: wrapper
      `overflow-hidden` handles it). Apply `transition-transform group-hover:scale-105`
      to the framed screenshot. Header floats above (`relative isolate`, image layer
      `-z-10`) so the label/icon stay readable.
      **Lessons (2026-07-04):** (a) the landscape 3200×2000 screenshot at `w-[82%]` fills
      only ~half of a mobile *square* card — vertically center it below `sm`
      (`top-1/2 -translate-y-1/2`) and keep the `top-8` bottom-bleed on `sm+`; (b) give
      the image `priority` — it's the LCP on every route and lazy-loading it triggers a
      Next console warning; (c) `next/image` with a string src requires explicit
      `width`/`height`.
- [ ] **`components/blog-card.tsx`** — CardShell + text body per §1: Fraunces `text-3xl
      font-light` title, muted date line (use `formatDate`), excerpt
      `line-clamp-3 md:line-clamp-4 leading-relaxed tracking-tight text-neutral-700`.
      Content padding `p-5`. **Lessons (2026-07-04):** chester **bottom-anchors** the
      blog-card text block (obvious on chester.how/writing) — make the body link
      `flex h-full flex-col justify-end`; and give the card *body* links their own
      `focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-blue-200`
      (the §1 spec only put rings on nav items and the arrow icon — keyboard users
      tab to the body link too).

**Expected outcome:** Rendered in isolation on the dev homepage: hovering anywhere on a
card turns the shell `bg-neutral-100`, pops the white circle behind the arrow, and (for
projects) zooms the screenshot to 105%. Clicking anywhere on the card opens the external
URL in a new tab. Lint/typecheck pass.

### Step 7 — Pages & layout

**Do:**
- [ ] **`app/layout.tsx`**: shared shell — chester's container (`mx-auto w-full
      max-w-screen-sm px-8 md:max-w-screen-md lg:max-w-screen-lg xl:max-w-screen-2xl`),
      `SiteNav` on top, `{children}`, then `Footer` (step 8). Site metadata: title
      `keymetrics.world`, description e.g. "A data-driven exploration of how things
      work." Verify the Next 16 metadata API in the bundled docs.
- [ ] **`app/page.tsx` (home)**: grid `grid grid-cols-1 sm:grid-cols-2`; every cell
      `px-1 pb-2` (the gutter system) and `sm:aspect-[2/1]` on desktop; on mobile,
      cards are `aspect-square`, the intro cell auto-height.
  - Cell 1: transparent intro cell (`p-4 sm:p-8`), `<h1>` = "Welcome to
    keymetrics.world, a data-driven exploration of how things work" styled
    `font-serif text-2xl sm:text-3xl lg:text-4xl font-light !leading-tight
    text-neutral-400`, with **keymetrics.world** (and optionally "how things work")
    in `text-neutral-900` spans, mirroring chester's two-tone intro.
  - Remaining cells: `getHomeFeed()` mapped to `ProjectCard` / `BlogCard` by `kind`.
    (With current content: EIP-7702 post is newest → first card, BundleBear second.)
- [ ] **`app/projects/page.tsx`**: `<h1>` `projects.` (lowercase + period) in Fraunces,
      `text-6xl md:text-8xl font-extralight`; draft subtitle (muted, `max-w`-constrained):
      *"Data apps and dashboards I've built to explore how onchain systems work."*;
      then the **two-column** grid (same cell classes as home) of all projects.
- [ ] **`app/writing/page.tsx`**: `<h1>` `writing.` same style; draft subtitle:
      *"Research and analysis — long-form breakdowns of the metrics behind crypto's key
      trends."*; then the **four-column** grid: `grid grid-cols-1 sm:grid-cols-2
      lg:grid-cols-3 xl:grid-cols-4`, cells `aspect-square px-1 pb-2`, of all posts.
- [ ] Per-page `metadata` exports: `Projects · keymetrics.world`, `Writing ·
      keymetrics.world`.
- [ ] Delete the starter's demo content in `app/page.tsx`; remove
      `components/ui/button.tsx` if nothing imports it.

**Expected outcome:** All three routes render the correct layout at 1440px and 390px
widths (see §5 checklist for specifics). Browser tab titles correct. `pnpm build`
succeeds with all three routes statically generated (they're all static data — no
dynamic APIs used).

### Step 8 — Footer with ASCII globe

**Do:**
- [ ] `components/footer.tsx`: `flex flex-col items-center gap-4 pt-36 pb-20` containing:
  1. The ASCII globe in a `<pre aria-hidden="true">` — monospace, tiny
     (`text-[8px] sm:text-[10px] leading-[1.1]`), `text-neutral-400`,
     `select-none`. Starter art in §6 Appendix B (hand-tune freely; Kofi will review).
  2. `Made by Kofi` in `text-sm tracking-tight text-neutral-400`.

**Expected outcome:** Footer appears on all pages, globe is legible and doesn't cause
horizontal scroll at 320px viewport width, screen readers skip the art (`aria-hidden`)
and read "Made by Kofi".

### Step 9 — Favicon (`app/icon.svg`)

**Do:**
- [ ] Confirm in the bundled Next docs that `app/icon.svg` is the metadata-file
      convention for favicons in this version.
- [ ] Create `app/icon.svg`: a **simplified** character-globe — a few monospace
      characters (e.g. an `o`/`()`/meridian dashes composition) arranged in a circle on
      a transparent or near-white tile, sized to read as a globe at 16–32px. Text in the
      SVG must be converted to paths or drawn as shapes (SVG favicons can't rely on
      font loading).
- [ ] Delete `app/favicon.ico`.

**Expected outcome:** Hard-refresh shows the globe in the browser tab on all pages.
No 404 for `favicon.ico` in the network tab (Next serves the icon route; verify).
**Lesson (2026-07-04):** a *direct* fetch of `/favicon.ico` does 404 after deletion —
that's fine and expected. The criterion is that every page `<head>` carries
`<link rel="icon" href="/icon.svg?...">` so browsers never request favicon.ico.

### Step 10 — BundleBear screenshot asset

**Do:**
- [ ] Capture a clean desktop screenshot of `https://bundlebear.com` (viewport
      ~1440–1600px wide, no browser chrome, above-the-fold homepage). 2× scale if
      possible for retina crispness. (Claude's Chrome extension can do this, or any
      screenshot tool.)
- [ ] Save as `public/images/projects/bundlebear.png` — the path already referenced by
      `content/projects.json`. Optimize (`next/image` will resize, but keep the source
      under ~1MB).
      **Lesson (2026-07-04):** headless Chrome's default budget leaves BundleBear's
      charts empty — use `--virtual-time-budget=45000` +
      `--run-all-compositor-stages-before-draw`, then READ the PNG to confirm both
      charts rendered before accepting it. Working capture: 1600×1000 window at
      `--force-device-scale-factor=2` → 3200×2000 / 338KB.

**Expected outcome:** The project card on `/` and `/projects` shows the BundleBear
homepage in the curved-border/shadow frame against the gray98 card, visually matching
chester.how's project cards. Crisp on a retina display, no layout shift on load
(image has proper dimensions).

### Step 11 — Polish & fidelity pass

**Do:**
- [ ] Open chester.how and localhost:3000 side by side. Compare and tune: font weights
      and sizes, gray values, card radii, hover timing (default 150ms), the skeuo
      shadow, nav slide feel, spacing rhythm (`px-1 pb-2` gutters, `py-4` nav, `pt-36
      pb-20` footer).
- [ ] Verify every interactive element has a visible `focus-visible` ring and the
      whole site is keyboard-traversable in a sensible order.
- [ ] Check `cursor-alias` appears over card bodies and arrow icons.
- [ ] Responsive sweep at 320 / 390 / 768 / 1024 / 1440 / 1920px: no horizontal
      scrollbars, grids collapse correctly (home & projects: 2→1 col; writing:
      4→3→2→1), nav pill centers on mobile.

**Expected outcome:** A reviewer flipping between the two sites sees the same design
language; only the content, grid discipline, and globe/footer differ.

### Step 12 — Final verification & handoff

**Do:**
- [ ] `pnpm lint` — zero errors/warnings.
- [ ] `pnpm typecheck` — clean.
- [ ] `pnpm build` — succeeds; note all routes emit as static.
- [ ] `pnpm start` and re-run the §5 manual checklist against the production build.
- [ ] Run the content-edit drill from §5 (prove Kofi's editing workflow works).
- [ ] Commit history is clean per-step; open the repo for Kofi's review with a summary
      of any spec deviations you had to make.

**Expected outcome:** All gates green; manual checklist fully checked; ready for
deployment (hosting/deployment is explicitly **out of scope** for this plan).

---

## 4. Out of scope (do not build)

- Reading/Hobbies pages, image cards, hobby cards, CV link.
- A blog rendering engine, MDX, or per-post pages — posts live on bundlebear.com.
- Dark mode. CMS UI. Analytics. Deployment config.

---

## 5. Testing strategy

There is no test framework in the repo and we're not adding one for a static
three-page site. Quality is enforced by three automated gates plus a manual browser
protocol.

**Automated gates (run after every step, all must pass):**

| Gate | Command | Catches |
|---|---|---|
| Types | `pnpm typecheck` | Content-schema typos, bad imports, API misuse |
| Lint | `pnpm lint` | Next/React pitfalls, a11y basics, unused code |
| Build | `pnpm build` | Font loading, JSON imports, RSC/client boundary errors |

**Manual browser protocol** (run at step 7, step 11, and against `pnpm start` at
step 12 — in Chrome, at 1440px and 390px unless noted):

> **Lesson (2026-07-04) for agent-run checks:** headless Chrome ignores
> `--window-size` widths below ~500-600px — a "390px" screenshot is actually a
> clipped ~500px layout that *looks* like horizontal overflow but isn't. To test
> mobile widths headlessly, screenshot a harness page containing a fixed-width
> `<iframe>` of the target URL. Verify any suspected overflow against a control
> site (chester.how) before "fixing" it.

1. **Home**: first row = intro H1 (col 1) + newest card (col 2); rows below are 2-col;
   cards are 2:1 wide on desktop. At 390px: single column, square cards, intro on top.
2. **/projects**: "projects." Fraunces title + subtitle; BundleBear card in a 2-col
   grid; screenshot framed (curved border, shadow, gray98 bg).
3. **/writing**: "writing." title + subtitle; EIP-7702 card in a 4-col grid (desktop);
   card shows title "EIP-7702 2025 Year in Review", date "December 28, 2025", the
   excerpt, clamped.
4. **Cards**: hover anywhere → shell darkens to neutral-100, arrow gets white circle +
   skeuo shadow, project screenshot zooms to 105%; click → correct URL opens in a
   **new tab** (bundlebear.com / the EIP-7702 post).
5. **Nav**: highlight rests under the active item on each route; hover slides it;
   mouse-leave returns it; Home/Projects/Writing navigate correctly; GitHub/Twitter
   open the right profiles in new tabs; socials hidden + pill centered at 390px.
6. **Nav stickiness**: add temporary tall content (or zoom) — pill stays pinned with
   blur over cards while scrolling.
7. **Footer & icon**: ASCII globe + "Made by Kofi" on every page; browser tab shows the
   globe favicon and correct titles.
8. **Fonts**: DevTools computed styles — H1s/card titles = Fraunces, body/nav/labels =
   Inter, no fallback-font flash on hard reload.
9. **Keyboard**: Tab through nav → cards → socials; focus rings visible; Enter on a
   focused card link opens it.
10. **Console**: zero errors/warnings on all three routes.

**Content-edit drill** (validates the "CMS" promise): add a fake post object to
`content/blog.json` with today's date → it appears first on `/` and `/writing` after
reload with correctly formatted date; then break a key name (`titel`) → `pnpm
typecheck` fails loudly; revert both. This proves Kofi can maintain content by editing
JSON alone.

---

## 6. Appendices

### Appendix A — Initial content files (exact)

`content/projects.json`:
```json
[
  {
    "slug": "bundlebear",
    "title": "BundleBear",
    "url": "https://www.bundlebear.com",
    "image": "/images/projects/bundlebear.png",
    "imageAlt": "Screenshot of the BundleBear homepage",
    "date": "2023-05-01"
  }
]
```
*(`date` orders the home feed; 2023-05-01 is a placeholder — ask Kofi for BundleBear's
real launch date, or leave it: anything older than the blog post gives the intended
order.)*

`content/blog.json`:
```json
[
  {
    "slug": "eip7702-2025-year-in-review",
    "title": "EIP-7702 2025 Year in Review",
    "url": "https://www.bundlebear.com/research/year-in-review/eip7702-2025",
    "date": "2025-12-28",
    "excerpt": "Annual review of EIP-7702 smart account adoption, authorized contracts and the 7702 X 4337 overlap"
  }
]
```

Card labels are derived, not stored: `Projects · {title}` and `Writing · Blog`.

### Appendix B — ASCII globe starter (hand-tune before shipping)

```
        .-::::::-.
     .:'   ___    ':.
    /   .-'   '-.    \
   :   /  .---.  \    :
   :   | (     ) |    :
   :   \  '---'  /    :
    \    '-.___.-'   /
     ':.          .:'
        '-::::::-'
```

Keep it ≤ ~11 lines / ~22 chars wide so it sits quietly above "Made by Kofi".
The favicon (step 9) is **not** this block — it's a simplified vector globe.

### Appendix C — chester.how extracted-class cheat sheet

| Piece | Classes (verbatim from live site) |
|---|---|
| Main container | `mx-auto w-full max-w-screen-sm px-8 font-sans md:max-w-screen-md lg:max-w-screen-lg xl:max-w-screen-2xl` |
| Nav row | `pointer-events-none sticky top-0 isolate z-10 flex items-center justify-center py-4 px-1 md:justify-between` |
| Nav pill | `pointer-events-auto relative flex rounded-lg border border-neutral-200 bg-white/70 p-1 shadow-md backdrop-blur-md` |
| Nav item | `rounded py-1 px-2 text-sm tracking-tight transition-colors focus-visible:ring-4 focus-visible:ring-blue-200 hover:text-neutral-900` + `text-neutral-900` (active) / `text-neutral-400` |
| Nav highlight | `absolute left-0 -z-10 h-7 rounded bg-neutral-200 backdrop-blur transition-[width,transform,opacity]` |
| Grid cell gutter | `px-1 pb-2` on every cell; no grid `gap` |
| Card shell | `group h-full w-full overflow-hidden rounded-lg bg-neutral-50 transition-colors focus-within:bg-neutral-100 hover:bg-neutral-100` |
| Card header | `flex items-center justify-between pl-4 pr-2 pt-2 text-sm tracking-tight text-neutral-400` |
| Arrow icon link | `flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-alias group-hover:bg-white group-hover:text-neutral-900 group-hover:shadow-skeuo group-focus-within:bg-white group-focus-within:text-neutral-900 group-focus-within:shadow-skeuo focus-visible:ring-4 focus-visible:ring-blue-200` (use `size-8` in our code per skill rules) |
| Project image | `absolute -z-10 h-full w-full cursor-alias object-contain transition-transform group-hover:scale-105` (ours: framed inset wrapper instead of full-bleed) |
| Blog card body link | `cursor-alias p-5` |
| Blog title | `font-serif text-3xl font-light` |
| Blog date | `mt-2 mb-4 block text-sm tracking-tight text-neutral-400` |
| Blog excerpt | `leading-relaxed tracking-tight text-neutral-700 line-clamp-3 md:line-clamp-4` |
| Home intro H1 | `font-serif text-2xl font-light !leading-tight text-neutral-400 sm:text-3xl lg:text-4xl` (+ darker spans for key words) |
| Listing title | Fraunces, 96px / wght 200 desktop → `text-6xl md:text-8xl font-extralight font-serif`, lowercase + "." |
| Footer | `flex justify-center pt-36 pb-20` |
