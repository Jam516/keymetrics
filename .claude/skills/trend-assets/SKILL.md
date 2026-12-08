---
name: trend-assets
description: Make the social assets for a /trends project with pnpm assets (OG card 1200x630, X hero 1600x900, 4:5 portrait 1080x1350, interaction recording, THREAD.md draft). Use when asked for the card, hero image, social images, screen recording or tweet thread for Day N.
argument-hint: <slug> [--force]
---

# pnpm assets: cards, hero, recording, thread

1. The images are the kit's frame (the short title, "0xTrends" and the date, keymetrics.world) around the project's own visual, `card.tsx` (contract: `CardModule` in `kit/project/story.ts`; examples: projects/tether/card.tsx and projects/street-ticker/card.tsx): art drawn from `data/public`, no axes, the one highlight in the accent, no number that isn't a claim. They render through `/trends/<slug>/card` (1200x630), `/trends/<slug>/card/hero` (1600x900) and `/trends/<slug>/card/portrait` (1080x1350). Get the visual right first at `/trends/<slug>/card` in `pnpm dev`, then make `project.json` `card.alt` say what the image shows. (`card.before`/`big`/`after`/`bars` still feed the default visual, a lookup's result cards and the thread draft.)
2. Run `pnpm assets <slug>`. It writes `assets/og.png`, `assets/hero.png`, `assets/portrait.png` and `assets/interaction.mp4` (gitignored; it runs the project's `record.mjs` if there is one), and drafts `THREAD.md`. It never overwrites an existing `THREAD.md` without `--force`; don't pass it once Kofi or the editor has worked on the thread.
3. Look at the three PNGs. The number must read on a phone in about a second; nothing clipped or overlapping.
4. `THREAD.md`: 4 to 6 tweets, the hook with the number first, "0xTrends: <title>" and the link last. Every number in it must be a claim in `project.json` (`pnpm check` scans it).
5. Commit the PNGs and `THREAD.md` with the project. Never post to X: Kofi does.
