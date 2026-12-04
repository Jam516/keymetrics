---
name: day-check
description: Run the /20 fact-check gate with pnpm check, which re-derives every claim in a project's project.json from the raw source and writes FACTCHECK.md. Use when asked to fact-check, verify the numbers of, or run pnpm check on a Day N project, and before /judge.
argument-hint: <day>
---

# pnpm check: the fact-check gate

1. Every number the page, card and thread state must be in `project.json` `claims` (the `Claim` shape in `kit/project/types.ts`: `id`, `text` as published, `value`, `unit`, `derivation` in plain words a stranger could follow, `sourceIndex` into `sources`). Derived numbers (ratios, gaps, counts) are claims too.
2. `fetch.py` must be able to recreate `data/raw/`: the reviewer starts from the raw source, not your analysis.
3. Run `pnpm check <day>`. A reviewer agent that has not seen `analysis/` re-derives each claim and scans `story.tsx` and `THREAD.md` for numbers that are not claims. It writes `projects/<dir>/FACTCHECK.md` and appends its run (tokens, usd) to `cost.json`.
4. Read the front matter. `verdict: PASS` only when every claim is PASS and `unclaimed: 0`.
   - FAIL: the table gives the value found. Fix the analysis or the copy (never bend a claim to match a wrong page), rebuild `data/public/`, re-run.
   - CANNOT VERIFY: fix the derivation or source so it can be checked, or take the number off the page. Only Kofi can accept an exception.
   - Numbers not in claims: add them as claims or remove them.
5. `FACTCHECK.md` front matter records `tree:`, the judged tree of the folder it checked (`node kit/cli/tree.mjs <day> --worktree`: the folder without `FACTCHECK.md`, `JUDGE.md` and `cost.json`). `pnpm ship` refuses unless it equals the tree at HEAD, so any edit after a PASS (story, thread, project.json, assets) needs a new `pnpm check`. Commit the folder as it stood during the check.
6. The reviewer runs on `claude-opus-5-5` (pinned); `--model <id>` overrides it. `cost.json` `runs[]` records the model, tokens and usd the claude result reports, with the per-model split in `models`.
7. Never edit `FACTCHECK.md` by hand. Commit it with the project.
8. The reviewer replies with a fenced JSON block (`kit/cli/prompts/factcheck.md`) and the CLI renders `FACTCHECK.md` from it. The raw result is kept as `<tmp>/kit-check-<dir>-XXXX.result.json`, recording the tree it checked. If a run comes back INVALID because of how the result was parsed, fix the parser and re-parse it for free with `pnpm check <day> --from <that file>`: it refuses unless the folder's tree is unchanged. Never re-run a paid check just to re-parse.
