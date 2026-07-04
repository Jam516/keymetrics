---
name: content-update
description: Add or edit a project or blog post on keymetrics.world — the JSON content workflow, project screenshot capture recipe, and verification steps. Use whenever asked to add a project, add a post/article/writing entry, update card content, replace a project screenshot, or fix content dates/ordering.
---

# Updating content on keymetrics.world

All site content lives in two JSON files typed by `lib/content.ts`. Adding content
never requires touching components — if a content change seems to need component
edits, stop and re-read this file; you're probably doing it wrong.

## Data model (`lib/content.ts`)

```ts
type Project = { slug: string; title: string; url: string;
                 image: string; imageAlt: string; date: string } // date: YYYY-MM-DD
type BlogPost = { slug: string; title: string; url: string;
                  date: string; excerpt: string }
```

- `date` drives ordering everywhere: newest-first on `/projects`, `/writing`, and the
  interleaved homepage feed (`getHomeFeed()` merges both lists). To position an item,
  set its date — there are no featured flags.
- `url` is the **external** destination (bundlebear.com or a post hosted there);
  this site hosts no article content. Cards open it in a new tab.
- Card labels are derived, not stored: `Projects · {title}` / `Writing · Blog`.
- Dates are parsed and formatted as UTC (`formatDate`) — never worry about timezones,
  just write `YYYY-MM-DD`.

## Add a blog post

1. Append an object to `content/blog.json` (slug: kebab-case, unique; excerpt: 1–2
   sentences, it gets line-clamped to 3–4 lines).
2. Run `pnpm typecheck` — a typo'd or missing key fails loudly here (this is the
   safety net; trust it).
3. Verify: `pnpm build`, then check the post appears on `/` and `/writing` in the
   right feed position with a correctly formatted date.

## Add a project

1. Capture a screenshot of the project site (recipe below) and save it as
   `public/images/projects/<slug>.png`.
2. Append an object to `content/projects.json` referencing that image path, with a
   real `imageAlt`.
3. Same verification as posts (appears on `/` and `/projects`; screenshot renders
   inside the CSS frame — gray card, rounded border, shadow).

### Screenshot capture recipe (proven 2026-07-04)

Store a **plain** screenshot — the `ProjectCard` component renders the gray
background, rounded frame, and shadow (do NOT bake framing into the PNG; this is a
deliberate deviation from chester.how).

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new `
  --screenshot="<absolute-path>.png" --window-size=1600,1000 `
  --force-device-scale-factor=2 --hide-scrollbars `
  --virtual-time-budget=45000 --run-all-compositor-stages-before-draw `
  "<url>"
```

- The 45s virtual-time budget + compositor flag matter: dashboards with charts render
  their chrome quickly but fill charts late — a 15s budget produced empty plots.
- **READ the PNG afterward** to confirm the page fully rendered (no blank areas,
  no cookie walls) before accepting it.
- Target ≤ ~1MB. 1600×1000 @ 2× (3200×2000) landed at ~340KB for bundlebear.com;
  if over budget, drop `--force-device-scale-factor` to 1.
- Landscape screenshots are expected — `ProjectCard` centers them in mobile square
  cards and bottom-bleeds them on desktop 2:1 cards. Don't crop to portrait.

## Gates before you're done

`pnpm typecheck` && `pnpm lint` && `pnpm build` — all clean, all three routes static.
If asked to commit: stage only the content/image files you touched.

## What NOT to do

- Don't add content fields, YAML, MDX, per-post pages, or a CMS — out of scope by
  Kofi's decision (see `docs/keymetrics-site-plan.md` §4).
- Don't reorder JSON arrays to control display order — dates control order.
- Don't edit `lib/content.ts` types for a routine content add. If a genuinely new
  field is needed, that's a design change — flag it to Kofi first.
