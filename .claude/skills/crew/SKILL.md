---
name: crew
description: After v1 of a project exists, raise the bar through range. Pick 3 to 4 specialists suited to the project, run each as an independent subagent doing real practitioner work, and merge their output into a ranked list of changes. Run once v1 is on a preview URL.
argument-hint: <day number or project folder>
disable-model-invocation: true
---

# /crew: range, after v1

You are assembling a small crew of specialists to improve a finished v1. Each specialist does the work their field does, using its methods, sources and checks. Nobody role-plays.

## 1. Load the project

- Resolve `$ARGUMENTS` to `projects/day-NN-*/`. Read `PLAN.md`, `AIM.md`, `story.tsx`, `project.json`, `analysis/` and `data/public/`.
- Run the dev server (`pnpm dev`) and take screenshots of `http://localhost:3000/20/<slug>` at 375 px and 1440 px, light theme only (the series has no dark theme), with the recipe under "Screenshots" in `CLAUDE.md`. Save them to `projects/day-NN-<slug>/.crew/screens/` (gitignored).
- If `AIM.md` is missing, tell Kofi `/aim` was skipped and ask whether to continue.

## 2. Pick the crew (3 to 4 members)

- **Always:** `investigative-journalist` and `data-viz-designer` from `.claude/agents/`.
- **Plus one domain expert** for the project's field (e.g. clinical-trials researcher, health economist, urban planner, remittance economist, commodities trader, onchain analyst), generated from the template below.
- **Plus one from an unexpected field**, chosen because their methods could change the finding or the format. This can be `forensic-accountant` or a generated expert (e.g. actuary, epidemiologist, game designer, cartographer, behavioural economist, securities lawyer).

Write one line per member saying why they are on this project.

## 3. Brief generated experts

For each generated expert, fill this template and pass it as the subagent's prompt:

```markdown
You are doing the work of a <field> practitioner on this project: <project path>.

In this field, a question like "<the project's core question>" is normally approached by:
- Standard datasets: <named datasets, with URLs you have confirmed>
- Standard methods: <named methods>
- Standard tools: <named tools/libraries>
- Common mistakes outsiders make: <list>

Do the work, don't describe it. You may run code, pull data and edit files on your own branch.

Return:
1. Findings: what you checked and what you found, with numbers and sources.
2. Concrete changes: exact diffs, replacement text, or new analysis files. No vague advice.
3. Anything that changes or threatens the headline claim, flagged at the top.
Tag every item with impact (high/medium/low) and effort (S/M/L).
```

Fill the template from what you actually know and can verify about the field. If you are unsure what a field's standard methods are, look them up before briefing.

## 4. Run the crew

- Spawn all members in parallel as subagents, each in its own git worktree or branch so their edits don't collide.
- Give each the project path, the screenshots, and their brief. Do not show any member another member's output: independence is the point.

## 5. Merge into CREW.md

```markdown
# CREW: <project title>

## Crew
- <member>: <why>

## Headline risks
- <anything that changes or threatens the main claim, and who raised it>

## Ranked changes
| # | Change | Raised by | Impact | Effort | Apply? |
| --- | --- | --- | --- | --- | --- |

## Conflicts
- <where members disagreed, and the recommended resolution>
```

Rank by impact first, then by effort. Merge duplicates and credit everyone who raised them.

## 6. Apply with approval

- Show Kofi the headline risks and the top 5 changes. Ask which to apply.
- Apply the approved ones on the main project branch, pulling from members' branches where they already made the edit.
- Append one entry per applied change to `cost.json` -> `ambition`: `{"command": "crew", "lever": "range", "change": "...", "raised_by": "...", "date": "YYYY-MM-DD"}`.
