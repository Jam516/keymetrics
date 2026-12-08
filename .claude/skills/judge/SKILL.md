---
name: judge
description: Before shipping a project, run the outside judge. Independent agents re-derive every claimed number from the raw source, review the design from screenshots, and check the copy, while CI checks performance. Writes JUDGE.md with a PASS or FAIL verdict that pnpm ship enforces.
argument-hint: <slug or project folder> [--full]
disable-model-invocation: true
---

# /judge: the outside judge, before shipping

You coordinate the checks; you do not perform or fix them yourself. The work being judged was produced in this repo, possibly by you, so nothing you believe about it counts as evidence. Only independent checks count.

## 1. Load the project

- Resolve `$ARGUMENTS` to `projects/<slug>/` (`<dir>` below; `<slug>` is `slug` in its `project.json`). Confirm `AIM.md` and `CREW.md` exist; if either is missing, record it as a FAIL and continue so Kofi sees the full picture.
- Commit the project folder as it stands, so the checks judge committed work: `git add projects/<dir> && git commit -m "projects/<dir>: work submitted to /judge"` (skip if `git status --porcelain projects/<dir>` is empty). Never push. If changes outside the project folder are part of this project (kit components it needs), ask Kofi before going on: the judged tree covers only the project folder.

## 1b. Full judge or re-run

A judge is a **re-run** when the project already has a committed `JUDGE.md` (PASS or FAIL) and `$ARGUMENTS` does not include `--full`. Otherwise it is **full**: the project's first judge, or Kofi asked for one. Full judges review everything. A re-run exists so the gate settles: a fresh reviewer re-reading the whole page keeps promoting old should-fixes to must-fix, so a re-run grades what changed and nothing else.

For a re-run, before spawning reviewers:
- `base` = the commit that last wrote `JUDGE.md`'s content, and `<old>` = the folder's path at that commit: `node kit/cli/tree.mjs <slug> --judge-base` prints both (`base <hash>` and `dir projects/<old>`). It finds the commit by JUDGE.md's content, not its path, so a folder moved since (projects/day-05-tether → projects/tether on 2026-12-06) keeps its base; never use a plain `git log -1 -- projects/<dir>/JUDGE.md`, which returns the rename commit and hides everything changed in it.
- `diff` = `git diff -M <base> HEAD -- projects/<old> projects/<dir> ':!**/JUDGE.md' ':!**/FACTCHECK.md' ':!**/FACTCHECK.cache.json' ':!**/cost.json'` (both paths, so a renamed folder diffs as renames, not as a new folder), plus `git diff <base> HEAD --stat -- kit app` so the reviewers know which shared code moved.
- `previous` = only the bullet list under "Failures to fix" in the previous `JUDGE.md` (not its reasoning, should-fixes or verdict table).

If the diff is empty outside the gate files and the previous verdict was PASS, there is nothing to judge: say so and stop.

## 2. Run the four checks

Run 2a, 2b and 2c as independent subagents in parallel. None of them may read `analysis/`, `AIM.md`, `CREW.md` or any previous `JUDGE.md`; on a re-run they get only `previous` and `diff` from step 1b.

**Severity rubric.** Paste this into the 2b and 2c prompts verbatim, and grade every item by it, so the same issue gets the same grade on every run. An item is MUST FIX (or, for copy, an overclaim) only if it is one of:
1. a factual error: a number, name, date or claim that is wrong;
2. an overclaim: wording that says more than the data supports;
3. a chart a reader can misread: the marks or labels lead an attentive reader to a wrong value, direction, order or comparison;
4. a legibility or accessibility failure against `kit/CONVENTIONS.md` (text under 12 px at 375 px, contrast, touch target, missing alt, colour as the only cue, overlap that hides text);
5. a performance target missed (2d).
Everything else is SHOULD FIX: style, polish, wording, layout preference, a missing extra. Each MUST FIX names which of 1–5 it is. Severity follows the rubric, not how often an item has come up.

**Re-run scope.** On a re-run, also paste this into the 2b and 2c prompts, followed by `previous` and `diff`: "You are re-judging after fixes. (i) For each previous must-fix, answer FIXED, NOT FIXED, or FIXED BUT the fix causes a new must-fix. (ii) Grade new MUST FIX items only where the diff changed the page: changed copy, changed components or styles, and anything visibly different in the screenshots because of them. (iii) An issue in content the diff did not touch is at most SHOULD FIX, listed under 'Unchanged content', with one exception: a factual error (rubric 1) is MUST FIX anywhere." You still review the full current page and screenshots, so you can see what a change affects.

**2a. Numbers (fact-check).** If `FACTCHECK.md` already says `verdict: PASS` and its `tree` equals `node kit/cli/tree.mjs <slug>`, it checked exactly this folder: reuse it and say so in the Numbers row. Otherwise run `pnpm check <slug>` (it renders the page through the dev server you started for 2b, or starts its own). Its deterministic scan of the rendered page, card text and `THREAD.md` finds every number not in `claims`; each one is a FAIL until added and checked. Its fact-check agent takes the claims with no cached PASS for the same fingerprint (`FACTCHECK.cache.json`; unchanged claims reuse their earlier PASS), fetches the raw sources listed in `project.json`, and re-derives each number independently. Each claim is PASS, FAIL (with the correct value) or CANNOT VERIFY (with the reason). It writes `FACTCHECK.md` (front matter `verdict: PASS` only when every claim is PASS and `unclaimed: 0`, plus `verified` and `reused`) and appends its run to `cost.json`. In the Numbers row, say how many claims were verified and how many reused.

**2b. Design.** Spawn `data-viz-designer` in review mode with only the screenshots (375 px and 1440 px, light theme only; take them with the recipe under "Screenshots" in `CLAUDE.md` and save them to `projects/<dir>/.judge/screens/`, which is gitignored), `assets/hero.png`, `assets/portrait.png` and the preview URL (or `http://localhost:3000/trends/<slug>` from `pnpm dev`). It returns MUST FIX and SHOULD FIX items. Any MUST FIX is a FAIL.

**2c. Copy.** Spawn `editor` in review mode with `story.tsx`, `project.json` (`title`, `hook`, `card`: the short title, the finding and the social card), `THREAD.md` and `assets/hero.png`. It checks that the title is short (2–4 words, no number) and accurate, that the hook states the finding with its number, that the thread's first tweet works alone, that caveats are present where the numbers need them, and that nothing overclaims. Any overclaim is a FAIL.

**2d. Performance and accessibility.** Run the CI suite for this project after `pnpm build`: Lighthouse on the throttled mobile profile (`pnpm ci:lighthouse`), the JS bundle budget (`pnpm ci:budget`), axe (`pnpm ci:a11y`), and link and OG-tag checks (`pnpm ci:links`). The configs live in `kit/ci/`. Any budget missed is a FAIL.

## 3. Write JUDGE.md

- First commit what the checks wrote (`FACTCHECK.md`, `FACTCHECK.cache.json`, `cost.json`), so the folder is clean again.
- Compute the judged tree: `node kit/cli/tree.mjs <slug>`. It is the project folder's tree at HEAD without `JUDGE.md`, `FACTCHECK.md`, `FACTCHECK.cache.json` and `cost.json` (the files the gates write), so `git rev-parse HEAD:projects/<dir>` would never match. `FACTCHECK.md`'s own `tree` must be the same hash; if it differs, the fact-check is stale and Numbers is a FAIL until `pnpm check` runs again.

```markdown
---
verdict: PASS | FAIL
tree: <output of node kit/cli/tree.mjs <slug>>
mode: full | rerun
base: <base commit, re-run only>
date: YYYY-MM-DD
---

# JUDGE: <project title>

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS/FAIL | |
| CREW.md present | PASS/FAIL | |
| Numbers | PASS/FAIL | n of m claims verified (FACTCHECK.md verdict) |
| Design | PASS/FAIL | must-fix count |
| Copy | PASS/FAIL | |
| Performance / a11y | PASS/FAIL | LCP, JS KB, Lighthouse scores |

## Failures to fix
- <each FAIL item, with what is needed to pass>

## Cannot verify
- <claims that could not be checked, and why>

## Previous must-fixes (re-run only)
- <each item from `previous`: FIXED / NOT FIXED / FIXED BUT ...>
```

`verdict` is PASS only if every row passes. On a re-run, a previous must-fix still NOT FIXED is a FAIL in its row. CANNOT VERIFY counts as a FAIL unless the claim is removed from the page or Kofi explicitly accepts it, in which case record his acceptance and reason under "Cannot verify".

## 4. Report and stop

- Append `{"command": "judge", "lever": "outside-judge", "change": "<verdict and main failures>", "date": "YYYY-MM-DD"}` to `cost.json` -> `ambition`.
- Commit `JUDGE.md` and `cost.json` together: `git add projects/<dir>/JUDGE.md projects/<dir>/cost.json && git commit -m "projects/<dir>: /judge <verdict>"`. Never push. `pnpm ship` also refuses a project folder with uncommitted changes, or a `FACTCHECK.md` without `verdict: PASS`.
- Show Kofi the verdict and the failures. Do not fix anything as part of this command. After fixes, `/judge` must be run again (a re-run, unless Kofi asks for `--full`); any change to the project folder (other than `JUDGE.md`, `FACTCHECK.md`, `FACTCHECK.cache.json` and `cost.json`) invalidates the tree hash, and `pnpm ship` will refuse a stale verdict or a stale fact-check.
