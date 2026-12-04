---
name: day-assets
description: Make the social assets for a /20 project with pnpm assets (OG card 1200x630, X hero 1600x900, 4:5 portrait 1080x1350, interaction recording, THREAD.md draft). Use when asked for the card, hero image, social images, screen recording or tweet thread for Day N.
argument-hint: <day> [--force]
---

# pnpm assets: cards, hero, recording, thread

1. The images render from `project.json` `card` (`before`, `big`, `suffix`, `after`, optional `bars` with one `hi: true`, `source`, `alt`) in the project's skin, through `/20/<slug>/card` (1200x630), `/20/<slug>/card/hero` (1600x900) and `/20/<slug>/card/portrait` (1080x1350). Get the card right first: `big` is the finding's number and `alt` states the finding.
2. Run `pnpm assets <day>`. It writes `assets/og.png`, `assets/hero.png`, `assets/portrait.png` and `assets/interaction.mp4` (gitignored; it runs the project's `record.mjs` if there is one), and drafts `THREAD.md`. It never overwrites an existing `THREAD.md` without `--force`; don't pass it once Kofi or the editor has worked on the thread.
3. Look at the three PNGs. The number must read on a phone in about a second; nothing clipped or overlapping.
4. `THREAD.md`: 4 to 6 tweets, the hook with the number first, the link and "Day N/20" last. Every number in it must be a claim in `project.json` (`pnpm check` scans it).
5. Commit the PNGs and `THREAD.md` with the project. Never post to X: Kofi does.
