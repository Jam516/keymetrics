---
name: day-new
description: Scaffold a new "20 Days, 20 Data Stories" project with pnpm new (project folder, project.json, story.tsx, PLAN.md stub, cost.json). Use when asked to start, create or scaffold Day N, a new /20 project or a new data story.
argument-hint: <day> <slug> --template <id> --skin <id> [--title "..."] [--no-preview]
---

# pnpm new: scaffold a /20 project

1. Pick the template from the format (the `build-day` skill says which fits which finding): `chart-story`, `scrolly`, `lookup`, `live` or `map-story`. Pick a skin from `kit/skins.ts`: `instrument` (house default), `terminal`, `after-dark`, `storefront`, `textile`, `treasury`. If Kofi named neither, ask, or use `chart-story` + `instrument` and say so.
2. The slug is short kebab-case; the page is `/20/<slug>`. Day is 1 to 20 (0 is the kit's own examples).
3. Run `pnpm new <day> <slug> --template <id> --skin <id>`. It creates `projects/day-NN-<slug>/` with `project.json` (status `draft`), a template `story.tsx` (plus `lookup.ts` for lookups), `PLAN.md` (Story, Finding I hope is true, Data, Format, Skin), `cost.json` (`started`, empty `ambition`), `fetch.py`, `build.py`, `analysis/` and `data/public/`.
4. Check it renders: `pnpm dev`, then `http://localhost:3000/20/<slug>`.
5. Next: Kofi fills `PLAN.md` and runs `/aim <day>`. Do not build before the plan is approved.

Never reuse a day or slug that already has a folder under `projects/`.
