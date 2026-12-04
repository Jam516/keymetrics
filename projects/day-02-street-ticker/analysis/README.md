# Analysis: Day 2, street-ticker

Notebooks, SQL and scripts that explore the data. The fact-checker never
reads this folder: every number the page states must also be a claim in
`project.json`, re-derivable from the raw source alone.

- `../fetch.py` recreates `../data/raw/` (gitignored, never committed).
- `../build.py` writes `../data/public/` (committed; budget 1024 KB).
