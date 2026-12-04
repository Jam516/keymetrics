---
name: judge
description: Before shipping a project, run the outside judge. Independent agents re-derive every claimed number from the raw source, review the design from screenshots, and check the copy, while CI checks performance. Writes JUDGE.md with a PASS or FAIL verdict that pnpm ship enforces.
argument-hint: <day number or project folder>
disable-model-invocation: true
---

# /judge: the outside judge, before shipping

You coordinate the checks; you do not perform or fix them yourself. The work being judged was produced in this repo, possibly by you, so nothing you believe about it counts as evidence. Only independent checks count.

## 1. Load the project

- Resolve `$ARGUMENTS` to `projects/day-NN-*/`. Confirm `AIM.md` and `CREW.md` exist; if either is missing, record it as a FAIL and continue so Kofi sees the full picture.
- Compute the project's tree hash: `git rev-parse HEAD:projects/<slug>`. If there are uncommitted changes in the project folder, stop and ask Kofi to commit first.

## 2. Run the four checks

Run 2a, 2b and 2c as independent subagents in parallel. None of them may read `analysis/`, `AIM.md`, `CREW.md` or any previous `JUDGE.md`.

**2a. Numbers (fact-check).** Run `pnpm check <day>`. The fact-check agent takes the `claims` list in `project.json`, fetches the raw sources listed there, and re-derives each number independently. Each claim is PASS, FAIL (with the correct value) or CANNOT VERIFY (with the reason). Also have it scan `page.mdx` and `THREAD.md` for numbers that are not in `claims`; each one found is a FAIL until added and checked.

**2b. Design.** Spawn `data-viz-designer` in review mode with only the screenshots (375 px and 1440 px, light and dark) and the live preview URL. It returns MUST FIX and SHOULD FIX items. Any MUST FIX is a FAIL.

**2c. Copy.** Spawn `editor` in review mode with `page.mdx`, `THREAD.md` and the hero image. It checks that the headline states the finding with its number, that the thread's first tweet works alone, that caveats are present where the numbers need them, and that nothing overclaims. Any overclaim is a FAIL.

**2d. Performance and accessibility.** Run the CI suite for this project: Lighthouse on the throttled mobile profile, the JS bundle budget, axe, and link and OG-tag checks. Any budget missed is a FAIL.

## 3. Write JUDGE.md

```markdown
---
verdict: PASS | FAIL
tree: <tree hash from step 1>
date: YYYY-MM-DD
---

# JUDGE: <project title>

| Check | Result | Details |
| --- | --- | --- |
| AIM.md present | PASS/FAIL | |
| CREW.md present | PASS/FAIL | |
| Numbers | PASS/FAIL | n of m claims verified |
| Design | PASS/FAIL | must-fix count |
| Copy | PASS/FAIL | |
| Performance / a11y | PASS/FAIL | LCP, JS KB, Lighthouse scores |

## Failures to fix
- <each FAIL item, with what is needed to pass>

## Cannot verify
- <claims that could not be checked, and why>
```

`verdict` is PASS only if every row passes. CANNOT VERIFY counts as a FAIL unless the claim is removed from the page or Kofi explicitly accepts it, in which case record his acceptance and reason under "Cannot verify".

## 4. Report and stop

- Append `{"command": "judge", "lever": "outside-judge", "change": "<verdict and main failures>", "date": "YYYY-MM-DD"}` to `cost.json` -> `ambition`.
- Show Kofi the verdict and the failures. Do not fix anything as part of this command. After fixes, `/judge` must be run again; any change to the project folder invalidates the tree hash, and `pnpm ship` will refuse a stale verdict.
