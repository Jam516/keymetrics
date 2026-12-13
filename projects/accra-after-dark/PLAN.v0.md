# Accra After Dark

Before the first `pnpm check` and every `/judge`, run the pre-judge self-check
(`.claude/skills/build-trend/SKILL.md` section 5):

- [ ] One-thing page: the description (project.json hook) is at most 3 sentences
- [ ] The description is plain speech: no jargon, no how-to text
- [ ] The method lives in the Methodology dialog (story.tsx methodology()), not on the page
- [ ] Ties say "joint" everywhere (hook, alt, thread, captions)
- [ ] Ranges compared unrounded; no "−0.0"
- [ ] Each claim's wording covers exactly the population measured
- [ ] Index base agrees across chart, labels, subtitle and alt
- [ ] No words that overclaim a test ("no clear gap", not "in line")
- [ ] Links cued; labels ≥12 px at 375 px; no horizontal scroll

## Decisions (Kofi, 13 December 2026)

Made in chat after three format mockups; they override the Format, Skin and Open questions sections below.

- **Format: map story** (`map-story` template). The one headline feature is a full-bleed map of the coast from Dakar to Lagos at Black Marble's ~500 m, with a year control and city buttons; the story sits in the panel. No separate scrolly, line chart or before/after slider on the page; the timelapse goes to X as the `pnpm assets` recording.
- **Dark theme for this trend.** A deliberate exception to "light theme only" (night lights read on black). Fixed dark, not `prefers-color-scheme`. The kit gets a per-project theme switch rather than a project restyling the page.
- **Cities:** Accra, Lagos, Abidjan, Dakar.
- **Outages:** annotate every reported load-shedding period in Ghana, each dated and sourced (annotations, not data).
- **Visual bar:** this page should take people's breath away, as if a team of animators and designers spent months on it. Push the map, the motion and the light rendering as far as the kit's performance budgets, reduced-motion rule and accessibility checks allow; improve the kit where it falls short. Kofi asked for a team of subagents on the build.
- **Data access:** NASA Earthdata token in `.env.local` as `EARTHDATA_TOKEN` (gitignored).

## Story

You can see Ghana's power cuts from space. Satellites photograph the Earth's night lights every night, and the record for West Africa's cities since 2012 is a story of growth and blackouts at the same time: Accra and Lagos spreading outwards while "dumsor" periods dim whole districts for months.

A visual essay showing 12+ years of West African city lights, with the outages and the growth told side by side.

## Finding I hope is true

- Accra's total night light fell X% during the 2014–2016 dumsor crisis and took Y months to recover.
- The 2024 outages show up as a measurable dip as well.
- Despite the blackouts, Accra's lit area grew Z% since 2012, and Lagos/Abidjan/Dakar grew by different amounts. One of them is a surprise.
- Abidjan, next door, kept its lights on through Ghana's crisis.

All numbers are placeholders until the analysis is done.

## Data

- **NASA Black Marble (VIIRS night lights)**: daily, monthly and annual products at about 500 m resolution from 2012, from NASA's LAADS archive. Use the corrected products (moonlight, atmosphere and snow adjusted, with quality flags), not raw radiance.
- **City boundaries**: GADM or OpenStreetMap administrative boundaries, or a fixed radius around each city centre. Pick one rule and apply it to every city.
- **Outage timeline**: dated events from the Ghana Energy Commission, ECG load-shedding announcements, and reputable news archives. Use these only as annotations, not as data.
- **Optional GDP check**: World Bank city or national GDP series, to test night lights as an economic proxy over the same years.

Caveats to handle in the piece:
- Cloud cover in the rainy season leaves gaps in daily images. Use monthly composites and quality flags, and show where data is missing rather than filling it silently.
- Light reflects electricity use and lighting, not wellbeing. Generators also produce light, so outages can be understated.
- Satellite sensors changed during the period. Check whether NASA's product is consistent across them, and say so.

## Format

Scrollytelling visual essay.

- Hero: a timelapse of Accra at night from 2012 to now, as a short video for X and an interactive slider on the page.
- Sticky graphic that steps through the story: growth → the 2014–2016 dimming → recovery → 2024 → today.
- A line chart of total city light for Accra, Lagos, Abidjan and Dakar, with outage periods shaded.
- A before/after slider comparing one neighbourhood across years.
- A short methods note on how night lights are used as an economic proxy, with the caveats.

Map tiles are generated at build time as PMTiles, so no tile server or paid map API is needed.

## Skin

Near-black with sodium-orange light. Minimal interface, so the imagery is the design. Type is understated and bright figures stand out against the dark.

## Open questions

- Which cities besides Accra: Lagos, Abidjan and Dakar, or a different set (e.g. Kumasi for a second Ghanaian city)?
- How far back to annotate outages: only the major crises, or every reported load-shedding period?
