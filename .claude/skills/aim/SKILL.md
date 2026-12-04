---
name: aim
description: Before building a project, raise its altitude and depth by rewriting PLAN.md the way a top practitioner in its field would. Run on a project folder before any v1 code is written.
argument-hint: <day number or project folder>
disable-model-invocation: true
---

# /aim: altitude + depth, before building

You are reshaping a project plan before anything is built. The goal is a plan that a top practitioner in the project's field would respect, aimed at an outcome rather than a deliverable. Deeper, not bigger.

## 1. Load the project

- Resolve `$ARGUMENTS` to `projects/day-NN-*/`. Read `PLAN.md`, `project.json`, and anything already in `analysis/`.
- If there is no `PLAN.md`, stop and ask Kofi for one. Do not invent the story.

## 2. Altitude: what is this for?

Answer briefly, in writing:

- What should happen in the world after this ships? Name the specific outcome (e.g. "UK readers use their right to choose a hospital", "Ghanaian press cites the cocoa number", "people send remittances by a cheaper route").
- What is the outcome behind the stated deliverable, one level up?
- What durable thing could this leave behind: a bot, a dataset others reuse, a component for later days, a recurring feed?
- What would make someone with a big audience share it (a journalist, a policymaker, a famous account in the niche)?

## 3. Depth: what would the best practitioner do?

Identify the field or fields the project sits in (there are often two, e.g. health economics + geospatial analysis). For each, answer:

1. What would a top practitioner do here that the plan does not ask for?
2. What is the rawest starting material they would use (the primary source, the full dataset, the microdata rather than a published aggregate)?
3. Which specific methods and tools would they use? Name them.
4. What independent check would prove the result right (a second source, a holdout period, a known published figure to reconcile against)?
5. What in the current plan would they consider naive or misleading?

## 4. Verify before proposing

- For every dataset, API or source you propose, open its page or docs and confirm it exists, is public, and has the fields you need. Record the URL.
- Mark anything you could not confirm as `UNVERIFIED`. Never present an unverified source as the plan.

## 5. Set one unreasonable target

Pick the single most ambitious version of the core build that is still achievable (the full national dataset, live rather than static, every country rather than five, sub-second lookups) and write it into the plan as the expected target, not a stretch goal.

## 6. Rewrite the plan

- Copy the current plan to `PLAN.v0.md`, then rewrite `PLAN.md`. Keep Kofi's story and voice; change the substance.
- Add a **Claims to verify** list: every number the headline or thread will rely on. Copy it into the `claims` array in `project.json` (the `Claim` shape in `kit/project/types.ts`: `id`, `text`, `value`, `unit`, `derivation`, `sourceIndex`).
- Keep the plan buildable within the project's budget: one day of work, and its template's data and JS budgets (`kit/CONVENTIONS.md`, `kit/ci/`). If the deeper version won't fit, cut scope (fewer countries, one city) rather than rigour, and say what you cut.

## 7. Write AIM.md

```markdown
# AIM: <project title>

**Outcome:** <one sentence>
**Durable leftover:** <what this leaves behind, or "none">

## Changes to the plan
| Change | Lever | Why a top practitioner would do this | Effort |
| --- | --- | --- | --- |

## Considered and rejected
- <idea>: <reason>

## Unverified
- <item>: <what is needed to confirm it>
```

## 8. Log and stop

- Append one entry per meaningful change to `cost.json` -> `ambition`: `{"command": "aim", "lever": "altitude|depth", "change": "...", "date": "YYYY-MM-DD"}`.
- Show Kofi a short summary of what changed and why, and wait for approval. Do not start building.

## Rules

- Do the practitioner's work; do not imitate their voice.
- Do not add sections, features or charts just to look thorough. Every change must make the finding more true, more surprising, or more useful.
