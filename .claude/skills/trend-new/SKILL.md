---
name: trend-new
description: Scaffold a new "0xTrends" project with pnpm new (project folder, project.json, story.tsx, PLAN.md stub, cost.json). Use when asked to start, create or scaffold a new trend, a new /trends project or a new data story.
argument-hint: <slug> --template <id> [--title "..."] [--example] [--no-preview]
---

# pnpm new: scaffold a /trends project

1. Pick the template from the format (the `build-trend` skill says which fits which finding): `chart-story`, `scrolly`, `lookup`, `live` or `map-story`. There are no skins: every trend has keymetrics.world's look. If Kofi named no template, ask, or use `chart-story` and say so.
2. The slug is short kebab-case and names the folder and the page: `projects/<slug>/`, `/trends/<slug>`. Trends are not numbered; the date shown is project.json `published` (today for a draft; `pnpm ship` sets the ship date). `--example` makes a kit example in `projects/example-<slug>/`, off the hub.
3. Run `pnpm new <slug> --template <id>`. It creates `projects/<slug>/` with `project.json` (status `draft`), a template `story.tsx` (plus `lookup.ts` for lookups), `PLAN.md` (Story, Finding I hope is true, Data, Format), `cost.json` (`started`, empty `ambition`), `fetch.py`, `build.py`, `analysis/` and `data/public/`.
4. Check it renders: `pnpm dev`, then `http://localhost:3000/trends/<slug>`.
5. Next: Kofi fills `PLAN.md` and runs `/aim <slug>`. Do not build before the plan is approved.

Never reuse a slug that already has a folder under `projects/`.
