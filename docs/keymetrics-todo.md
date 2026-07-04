# keymetrics.world — Factory Todo Tracker

Plan doc: `C:\Users\kufuo\Documents\Claude Projects\keymetrics\plans\keymetrics-site-plan.md`
Repo: `C:\Users\kufuo\Documents\Claude Projects\keymetrics\keymetrics`
Run started: 2026-07-04

Statuses: Todo → In Progress → In Review → Done | Blocked

## Global learnings
- Step 0 was already done before this run: git repo exists (baseline commit `912c606`), `pnpm install` done, scripts: `pnpm typecheck` / `pnpm lint` / `pnpm build`.
- Codex companion runtime: `node "C:\Users\kufuo\.claude\plugins\cache\openai-codex\codex\1.0.5\scripts\codex-companion.mjs" task "<prompt>" --write --effort high`
- Codex CANNOT touch `.git`, run git commands, write outside repo root, or (assume) reach the network. All git ops, pnpm installs/CLI runs needing network, and this tracker are Claude-worker-side.
- Repo is Tailwind v4 CSS-first + shadcn base-mira (base-ui, `render` prop not `asChild`). AGENTS.md: read `node_modules/next/dist/docs/01-app/` before Next-specific code.
- Multiple workers may commit concurrently: each worker must `git add` ONLY its own task's files and retry briefly if `.git/index.lock` is contended.
- Codex ops (hard-won): launch `task` with run_in_background=true (foreground Bash's 2-min timeout SIGTERMs the launcher and can orphan/stall the thread), then poll `status <task-id> --wait`; tell Codex to apply file changes ONE AT A TIME (batched applies hang); inside Codex's sandbox use `pnpm.cmd` not `pnpm`; `status`/`cancel` take the `task-*` id; cancel under Git Bash needs `MSYS_NO_PATHCONV=1`.

---

## T0 — Setup / git init (plan Step 0)
- Status: **Done** (pre-existing)
- Notes: baseline commit `912c606 chore: baseline starter`.

## T1 — Fonts + remove dark mode (plan Steps 1–2)
- Status: Done (independently re-verified at HEAD `1e118b1` by T10: lint/typecheck/build green, production-build route checks + screenshots passed)
- Files: `app/layout.tsx`, `app/globals.css`, delete `components/theme-provider.tsx`, `package.json` (remove next-themes)
- Notes:
  - Commit `9801ac3` (app/layout.tsx, app/globals.css, deleted components/theme-provider.tsx, package.json, pnpm-lock.yaml).
  - Gates: `pnpm typecheck` PASS, `pnpm lint` PASS, `pnpm build` PASS (Google Fonts downloaded fine — no next/font/local fallback needed; all routes static).
  - Next 16 font API: Codex verified against bundled docs — `Inter`/`Fraunces` named imports from `next/font/google`; `variable`/`subsets`/`axes` options all valid; variable fonts default to full weight range (no `weight` option needed). Same as Next 15 conventions.
  - Tailwind v4: fonts registered via `@theme inline` in globals.css referencing the next/font CSS vars; `--shadow-skeuo` token creates the `shadow-skeuo` utility. `suppressHydrationWarning` also removed from `<html>` (only existed for next-themes).
  - Lockfile sync: `pnpm remove next-themes` errors once Codex has already edited package.json — use plain `pnpm install` to prune lockfile/node_modules instead.
  - Codex ops learnings: (1) first job (`task-mr6tul7v-8vbvqa`) hung permanently at "Applying 4 file change(s) → File changes failed" (only 1 of 4 applied; T2's job logged the same failure) — cancelled and re-dispatched with instruction to apply file changes ONE AT A TIME, which worked. (2) `codex-companion.mjs cancel` breaks under Git Bash (mangles `taskkill /PID` into a Git path) — prefix `MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'` or run from PowerShell. (3) `status`/`cancel` take the `task-*` job id from the `status` list, NOT the Codex thread/session id the launcher prints.

## T2 — Content layer (plan Step 3)
- Status: Done (independently re-verified at HEAD `1e118b1` by T10: lint/typecheck/build green, production-build route checks + screenshots passed)
- Files: `content/projects.json`, `content/blog.json`, `content/README.md`, `lib/content.ts`
- Notes:
  - Commit `e82a335` (feat: typed content layer). tsconfig.json NOT changed (`resolveJsonModule` was already true).
  - Gates: `pnpm typecheck` PASS, `pnpm lint` PASS (Claude-side, after Codex run).
  - Safety-net drill: renamed `"title"`→`"titel"` in blog.json → typecheck FAILED with TS2322 "Property 'title' is missing ... but required in type 'BlogPost'"; reverted → typecheck passes again. Drill verified.
  - JSON typing: Codex used explicit annotations (`const posts: BlogPost[] = postsJson`) instead of `satisfies` — `satisfies` alone on a JSON import binding wasn't relied on; the annotation gives the same missing/misspelled-key failure and produced the drill error above. Both JSON files match plan Appendix A verbatim.
  - Codex learnings: (1) first job hung permanently after an "Applying 4 file change(s) ... File changes failed" event — apply_patch batch partially landed (both JSONs written, content.ts/README lost) and the job went silent >20 min; had to cancel and re-dispatch a smaller follow-up job, which succeeded. Prefer small file batches per Codex job. (2) `codex-companion.mjs task` run in FOREGROUND Bash dies at the 2-min tool timeout (exit 143) but the job keeps running server-side — get the job id from `status` (job-id `task-...`, not the thread/session id) and block with `status <job-id> --wait --timeout-ms 540000` loops. (3) Codex sandbox blocks `pnpm.ps1` under PS execution policy; `pnpm.cmd typecheck` works.

## T3 — shadcn base components (plan Step 4)
- Status: Done (independently re-verified at HEAD `1e118b1` by T10: lint/typecheck/build green, production-build route checks + screenshots passed)
- Files: `components/ui/card.tsx`, `components/ui/navigation-menu.tsx`
- Notes: CLI runs are Claude-worker-side (network).
  - Commit `bd6d34c6985b077fc9efd8e63e85ef461d556374` (2 files, 268 insertions). No new deps: `@base-ui/react ^1.6.0`, `class-variance-authority`, `lucide-react` already in package.json — package.json/pnpm-lock.yaml untouched.
  - Gates: `pnpm typecheck` PASS, `pnpm lint` PASS (zero warnings). Codex review job (thread `019f2edf-2394-7c80-88f8-830bc35e996d`, --write --effort high): "No defects found; no files modified", self-verified with `pnpm.cmd typecheck`.
  - Learnings for T6 (SiteNav): navigation-menu exports `NavigationMenu`, `NavigationMenuList`, `NavigationMenuItem`, `NavigationMenuTrigger`, `NavigationMenuContent`, `NavigationMenuLink`, `NavigationMenuIndicator`, `NavigationMenuPositioner`, `navigationMenuTriggerStyle` (cva). Base-ui: custom elements via `render` prop, e.g. `<NavigationMenuLink render={<Link href="/" />}>Home</NavigationMenuLink>` — no `asChild`. `NavigationMenu` root auto-renders a `NavigationMenuPositioner` (portal+popup+viewport) after children; the pill only needs List/Item/Link so Trigger/Content can go unused. Props typed as `NavigationMenuPrimitive.Root.Props` etc.; file has no `"use client"` (primitives carry it) and uses the global `React` namespace without importing React (typechecks fine).
  - Learnings for T7 (cards): card.tsx exports `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter` — all plain divs with `data-slot` attrs; `Card` has `size` prop ("default" | "sm") driving a `--card-spacing` CSS var; default shell is `rounded-lg bg-card ring-1 ring-foreground/10` (chester look needs the ring stripped, `bg-neutral-50`).

## T4 — Footer + favicon (plan Steps 8–9)
- Status: Done (independently re-verified at HEAD `1e118b1` by T10: lint/typecheck/build green, production-build route checks + screenshots passed)
- Files: `components/footer.tsx`, `app/icon.svg`, delete `app/favicon.ico`
- Notes: Footer not rendered into layout yet — that's T8 (step 7). Commit `5b8be9c`. Gates: `pnpm typecheck` PASS, `pnpm lint` PASS (run Claude-side after Codex job; Codex also self-checked typecheck). Codex confirmed in bundled Next 16.2.6 docs that `app/icon.svg` is the app-icons metadata-file convention; `app/favicon.ico` deleted so Next serves the SVG icon route. ASCII globe verified verbatim vs plan Appendix B (embedded via template literal with escaped backslashes); `_globe.txt` temp file confirmed deleted. Favicon is pure shapes (circle + meridian ellipse + parallel-arc paths, `#404040` strokes, no `<text>`). Learning: in Codex's PowerShell sandbox `pnpm` (pnpm.ps1 shim) is blocked — use `pnpm.cmd`.

## T5 — BundleBear screenshot asset (plan Step 10)
- Status: Done (independently re-verified at HEAD `1e118b1` by T10: lint/typecheck/build green, production-build route checks + screenshots passed)
- Files: `public/images/projects/bundlebear.png`
- Notes: Committed as 9e2a378. Captured via headless Chrome (`--headless=new --screenshot --window-size=1600,1000 --force-device-scale-factor=2 --virtual-time-budget=45000`). 3200x2000 PNG, 338KB (337,853 bytes). Verified visually: full dashboard rendered incl. both charts (first attempt at 15s budget had empty chart plots; 45s budget + --run-all-compositor-stages-before-draw fixed it).

## T6 — SiteNav (plan Step 5)
- Status: Done (independently re-verified at HEAD `1e118b1` by T10: lint/typecheck/build green, production-build route checks + screenshots passed)
- Files: `components/site-nav.tsx` (+ render from layout deferred to T8 if cleaner)
- Notes: Commit `c5d21235a210d7f7eb35bef6099af90eb918a12c` (only components/site-nav.tsx; layout.tsx untouched). Gates: `pnpm typecheck` PASS, `pnpm lint` PASS (Codex's version had one lint error `react-hooks/set-state-in-effect`; Claude-side fix — reset hover state during render via a prevPathname useState instead of a useLayoutEffect). Composition: **plain `<nav>` + next/link, NOT the navigation-menu primitives** — base-ui's always-mounted popup portal + NavigationMenuLink's baked-in hover/focus styles fight the chester pill (comment in file); components/ui/navigation-menu.tsx unmodified. Learnings for T8: `import { SiteNav } from "@/components/site-nav"`, render `<SiteNav />` as first child inside the main container — it brings its own sticky `<header>` row incl. socials, no extra wrapper; client component, fine to render from the server layout; active-route logic: "/" exact, "/projects" & "/writing" also match nested paths. Ops learnings: first Codex job (task-mr6ucsx6-qwr65d) stalled 40+ min — launched via foreground Bash that hit the 2-min timeout; SIGTERM orphaned the Codex thread ("thread not found"). Relaunch with `run_in_background: true` completed in 1m41s — always background the `task` launcher. Also `codex-companion.mjs cancel` from Git Bash needs `MSYS_NO_PATHCONV=1` (taskkill /PID gets path-mangled otherwise).

## T7 — Card components (plan Step 6)
- Status: Done (independently re-verified at HEAD `1e118b1` by T10: lint/typecheck/build green, production-build route checks + screenshots passed)
- Files: `components/card-shell.tsx`, `components/project-card.tsx`, `components/blog-card.tsx`
- Notes:
  - Commit `a2d1f63` (a2d1f631de0e3a6fcfd230f7dfea902e36790095). Gates: `pnpm typecheck` PASS, `pnpm lint` PASS.
  - Props API for T8: `CardShell { label: string; href: string; className?: string; children: ReactNode }` (exported as `CardShellProps`); `ProjectCard({ project }: { project: Project })`; `BlogCard({ post }: { post: BlogPost })`. Types from `lib/content.ts`. All links external `target="_blank" rel="noreferrer"`.
  - ProjectCard uses `next/image` with explicit `width={3200} height={2000}` + responsive `sizes`; framed wrapper `absolute left-1/2 top-8 -z-10 w-[82%] -translate-x-1/2 rounded-xl shadow-2xl group-hover:scale-105`. Screenshot vertical placement (`top-8`) may need tuning in T9 polish once cards render in the `aspect-square` grid cells — 3200x2000 at 82% width is ~51% of card height, so it may not bleed off the bottom as on chester.how.
  - Fix applied post-Codex: added `text-base` to CardShell shell classes — base `Card` primitive sets `text-xs/relaxed`, which shrank the un-sized blog excerpt.
  - Codex learnings: one-file-at-a-time applies worked flawlessly (no hangs); Codex read Next 16 image docs and confirmed width/height required for string src.

## T8 — Pages & layout integration (plan Step 7)
- Status: Done (independently re-verified at HEAD `1e118b1` by T10: lint/typecheck/build green, production-build route checks + screenshots passed)
- Files: `app/layout.tsx`, `app/page.tsx`, `app/projects/page.tsx`, `app/writing/page.tsx`, deleted `components/ui/button.tsx`
- Notes:
  - Commit `d7af578` (5 files, 119+/76-). Codex job `task-mr6wajxm-5bh4rj` completed in 3m04s, one-file-at-a-time applies, no hangs.
  - Gates: `pnpm typecheck` PASS, `pnpm lint` PASS, `pnpm build` PASS — build output shows `/`, `/projects`, `/writing` all ○ (Static), plus /_not-found and /icon.svg.
  - Runtime smoke test (pnpm dev, curl): all three routes 200. Titles correct (`keymetrics.world`, `Projects · keymetrics.world`, `Writing · keymetrics.world`). Markers verified: "Welcome to" intro h1 + neutral-900 spans, ">projects.<", ">writing.<", "Made by Kofi" footer on all pages, BundleBear + EIP-7702 cards. Home feed order correct: EIP-7702 BlogCard first (2025-12-28), BundleBear ProjectCard second (2023-05-01) — note the post's URL is also on bundlebear.com, so a naive grep for "bundlebear.com" matches the blog card first; disambiguate by full path. Dev server killed (taskkill /T on the port-3000 PID tree); port 3000 verified free.
  - `components/ui/button.tsx` deleted — only importer was the old starter `app/page.tsx` demo (README.md still mentions Button in prose; left alone).
  - Deviations: none from plan spec. Discretionary choices within spec latitude: listing-page header wrapper `px-1 pt-8 pb-12`; subtitle `mt-4 max-w-xl leading-relaxed tracking-tight text-neutral-400`; home feed cell key `${item.kind}-${item.slug}`.
  - Learnings for T9 (polish): (1) intro cell is `px-1 pb-2 sm:aspect-[2/1]` with inner `p-4 sm:p-8` — auto-height on mobile as specced; check intro/card first-row alignment at 1440px. (2) ProjectCard screenshot `top-8` placement (T7 note) now renderable in real grid cells — verify bleed vs chester. (3) Layout wraps everything in a single `<main>` incl. SiteNav's `<header>` and Footer, per chester's DOM; if a11y outline matters, T9 could hoist header/footer out of main. (4) `<title>` grep confirmed per-page metadata merges with layout metadata (no template needed).

## T9 — Polish & fidelity pass (plan Step 11)
- Status: Done (independently re-verified at HEAD `1e118b1` by T10: lint/typecheck/build green, production-build route checks + screenshots passed)
- Files: `components/blog-card.tsx`, `components/project-card.tsx`
- Notes:
  - Commit `1e118b1` (1e118b1, 2 files). Gates: `pnpm typecheck` PASS, `pnpm lint` PASS. Dev server killed, port 3000 verified free.
  - Screenshot sweep (headless Chrome): home/projects/writing at 1440 + 768 + true-390 + true-320, vs live chester.how home+writing at 1440. **Headless-Chrome gotcha:** `--window-size=390` does NOT give a 390px layout viewport (Chrome enforces a ~500-600px minimum window; chester.how showed the identical clipping, proving it's an artifact) — wrap the URL in a fixed-width `<iframe>` harness page and screenshot that instead. First 390 shots looked like horizontal overflow; iframe shots proved the real layout is clean.
  - Defects found + fixed:
    1. BlogCard text was top-anchored; chester bottom-anchors title/date/excerpt (obvious on chester.how/writing) → body link now `flex h-full flex-col justify-end`.
    2. ProjectCard screenshot in mobile square cards hugged `top-8` leaving a dead bottom half (T7's flagged concern) → vertically centered on <sm (`top-1/2 -translate-y-1/2`), unchanged `top-8` bottom-bleed on sm+ (desktop bleed matches chester).
    3. Card body links (blog + project) had no `focus-visible` ring (nav/socials/arrow did) → added `focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-blue-200`.
    4. Console warning on every route: BundleBear image is the LCP but lazy-loaded → added `priority` to the next/image; warning confirmed gone in dev log.
  - Verified good (no change needed): grids collapse per spec (home/projects 2→1 with 2:1 desktop cells, writing square 4→3→2→1); intro cell first-row placement; pill centered + socials hidden <md; no horizontal overflow at 390 or 320; footer globe fits at 320; Fraunces/Inter usage and weights match reference; gray values/radii match; `max-w-screen-*` utilities DO compile in this Tailwind v4 (checked emitted CSS: `max-width: var(--breakpoint-sm)`) so the shell caps at 1536px; cursor-alias + shadow-skeuo present in CSS; all card links `target="_blank" rel="noreferrer"`; tab order = DOM order (nav → socials → cards).
  - No Codex jobs dispatched — all four fixes were one-line class/prop edits, self-applied per task latitude.
  - Deferred to Kofi's eye: skeuo-shadow strength vs live site on hover; whether mobile-centered screenshot should instead be larger/bleeding (chester's mobile project images are portrait crops that fill the card — ours is landscape so it floats framed); double focus indicator (UA outline + blue ring) — chester's extracted classes don't include `outline-none` either, so left authentic.

## T10 — Final verification & handoff (plan Step 12)
- Status: Done (independently re-verified at HEAD `1e118b1` by T10: lint/typecheck/build green, production-build route checks + screenshots passed)
- Notes:
  - No code changes needed; nothing committed. No Codex jobs. All results below are real, run 2026-07-04 at HEAD `1e118b1`.
  - **Gates:** `pnpm lint` PASS (zero errors/warnings), `pnpm typecheck` PASS, `pnpm build` PASS — `/`, `/projects`, `/writing` (plus `/_not-found`, `/icon.svg`) all emit ○ Static.
  - **Production server (`pnpm start`) checks:** all three routes 200. Markers verified in served HTML: home h1 (tags stripped) = "Welcome to keymetrics.world, a data-driven exploration of how things work" with darker spans; ">projects.<" / ">writing.<"; "Made by Kofi" on all pages; BundleBear card on / and /projects; "EIP-7702 2025 Year in Review" + "December 28, 2025" on / and /writing; titles `keymetrics.world` / `Projects · keymetrics.world` / `Writing · keymetrics.world`.
  - **Icon:** `/icon.svg` 200 `image/svg+xml`; head contains `<link rel="icon" href="/icon.svg?...">` on all pages so browsers never request favicon.ico. A direct fetch of `/favicon.ico` returns 404 (expected — `app/favicon.ico` was deliberately deleted in T4; the plan's "no favicon.ico 404" criterion is about the browser network tab, which is satisfied by the icon link).
  - **Screenshots (headless Chrome, 1440x900, vs production server):** home / projects / writing all match T9's polished state — intro + bottom-anchored EIP-7702 blog card in row 1, BundleBear framed screenshot bleeding off card bottom, lowercase Fraunces listing titles + subtitles, correct active nav item per route, socials top-right, ASCII globe + "Made by Kofi" footer. No regressions.
  - **Content-edit drill:** appended drill post (slug `drill-test`, date 2026-07-04) to content/blog.json → build PASS and prerendered `.next/server/app/index.html` + `writing.html` show "Drill Test Post" BEFORE the EIP-7702 post with formatted date "July 4, 2026". Then `"title"`→`"titel"` → `pnpm typecheck` FAILS loudly (TS2322 in lib/content.ts: title incompatible/missing). Reverted both; `git diff` on all project files empty; typecheck PASS again; `.next` rebuilt clean (0 occurrences of drill post).
  - **Cleanup:** production server killed; port 3000 verified free; no stray node processes from this task.
  - **History:** clean per-task, `912c606` baseline → `1e118b1` HEAD, nothing rewritten.
  - **Handoff summary for Kofi:**
    - (a) Commits: `912c606` baseline → `9e2a378` BundleBear screenshot → `5b8be9c` footer+favicon → `bd6d34c` shadcn card/navigation-menu → `9801ac3` fonts+no-dark-mode → `e82a335` content layer → `a2d1f63` card components → `c5d2123` SiteNav → `d7af578` pages+layout → `1e118b1` polish pass.
    - (b) Spec deviations across the run: SiteNav is a plain `<nav>` + next/link, NOT the navigation-menu primitives (base-ui popup portal + baked-in link styles fight the chester pill; primitives file kept unmodified) — T6; JSON typing uses explicit `const x: T[] =` annotations instead of `satisfies` (same safety net, proven by drill) — T2; ProjectCard screenshot is vertically centered on mobile (<sm) instead of chester's full-bleed portrait crops (our source image is landscape) — T9; header/footer live inside `<main>` (matches chester's DOM) — T8. Everything else per plan.
    - (c) Left for Kofi's eyeball: skeuo-shadow strength on hover vs live chester.how; whether the mobile framed-screenshot treatment should instead be larger/bleeding; (minor) double focus indicator (UA outline + blue ring) left authentic to chester.
  - Untracked working-tree note: only `.claude/settings.local.json` is dirty (permission-allowlist churn from the factory run; already dirty before T10 started). Not committed — Kofi's call.
