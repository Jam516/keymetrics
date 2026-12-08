---
name: trend-ship
description: Check whether a /trends project passes the ship gate, with pnpm ship --dry-run. Use when asked whether a trend is ready to ship, to run the gate, or to publish or deploy a /trends project. Agents only ever run the dry run; shipping to production is Kofi's call.
argument-hint: <slug>
---

# pnpm ship: the gate (agents: dry run only)

Run only `pnpm ship <slug> --dry-run`. It prints the gate result and deploys nothing.

The gate (`kit/cli/gate.mjs`) refuses unless, in `projects/<dir>/`:

- `AIM.md`, `CREW.md` and `JUDGE.md` exist;
- `JUDGE.md` front matter says `verdict: PASS` and its `tree` equals `node kit/cli/tree.mjs <slug>` (the folder's tree at HEAD without `JUDGE.md`, `FACTCHECK.md`, `FACTCHECK.cache.json` and `cost.json`), so any later edit makes the verdict stale;
- `FACTCHECK.md` says `verdict: PASS`, records `verified` and `reused` (written by the rendered-page check) and its `tree` equals the same hash, so an edit after the fact-check needs a new `pnpm check`;
- no scaffold placeholder (`DRAFT:`, from `pnpm new`) is left in `project.json`, `story.tsx` or the other files;
- `git status --porcelain projects/<dir>` is empty.

If it fails, report each failure and its fix (usually: fix, commit, re-run `pnpm check` and `/judge`).

Never:

- run `pnpm ship <slug>` without `--dry-run`: that deploys to production, which needs Kofi;
- use `--override`, in any form, for any reason. It is Kofi's call only, and the CLI refuses it in agent shells;
- edit `JUDGE.md`, `FACTCHECK.md` or a tree hash to get past the gate;
- push, promote a deployment or change DNS.

When the dry run passes, tell Kofi the project is ready and that `pnpm ship <slug>` is his to run.
