import assert from "node:assert/strict"
import { describe, test } from "node:test"

import { concatList, draftThread, hookTweet, parseArgs, parseThread, pngSize, threadMarkdown, tweetLength, URL_LENGTH } from "../assets.mjs"
import { exampleFromHint } from "../record/lookup.mjs"

const project = {
  slug: "ghost-trials",
  title: "Half of UK trials never report results",
  hook: "Of 4,210 trials registered since 2015, 2,105 have posted no results.",
  methods: "Trials registered on the ISRCTN registry, matched to results by ID. Completed trials only. Withdrawn trials are left out.",
  sources: [{ name: "ISRCTN registry", url: "https://www.isrctn.com", period: "2015–2025", retrieved: "2026-12-01", licence: "CC BY 4.0" }],
  claims: [
    { id: "total", text: "4,210 trials were registered since 2015.", value: 4210, derivation: "count", sourceIndex: 0 },
    { id: "missing", text: "2,105 have posted no results", value: 2105, derivation: "count", sourceIndex: 0 },
    { id: "share", text: "That is 50% of all trials.", value: 50, derivation: "2105/4210", sourceIndex: 0 },
    { id: "pharma", text: "Industry trials report 61% of the time.", value: 61, derivation: "share", sourceIndex: 0 },
    { id: "uni", text: "University trials report 38% of the time.", value: 38, derivation: "share", sourceIndex: 0 },
  ],
  card: { before: "Of UK trials since 2015,", big: "50", suffix: "%", after: "never report results", source: "ISRCTN", alt: "x" },
}

describe("tweet length", () => {
  test("counts every URL as 23 characters", () => {
    assert.equal(tweetLength("https://keymetrics.world/trends/a-very-long-slug-indeed-that-goes-on"), URL_LENGTH)
    assert.equal(tweetLength("0xTrends: https://x.co"), 10 + URL_LENGTH)
    assert.equal(tweetLength("£1,250 – ×"), 10)
  })
  test("counts an emoji as 2", () => {
    assert.equal(tweetLength("📈"), 2)
  })
})

describe("thread drafter", () => {
  test("hook tweet has the number and the hook, under 200", () => {
    const t = hookTweet(project)
    assert.ok(t.includes("50%"))
    assert.ok(t.includes(project.hook))
    assert.ok(tweetLength(t) <= 200)
  })

  test("falls back to the card line when card line + hook is over 200", () => {
    const p = { ...project, hook: "x".repeat(190) + "." }
    const t = hookTweet(p)
    assert.equal(t, "Of UK trials since 2015, 50% never report results.")
  })

  test("hard-fails a hook over 280", () => {
    const p = { ...project, card: { ...project.card, before: "y".repeat(300) } }
    assert.throws(() => hookTweet(p), /over 280/)
  })

  test("4–6 follow-ups, link last with 0xTrends and the title, all within 280", () => {
    const tweets = draftThread(project)
    const follow = tweets.slice(1, -1)
    assert.ok(follow.length >= 4 && follow.length <= 6, `${follow.length} follow-ups`)
    const last = tweets.at(-1)
    assert.match(last, /^0xTrends: /)
    assert.ok(last.endsWith("https://keymetrics.world/trends/ghost-trials"))
    for (const t of tweets) assert.ok(tweetLength(t) <= 280)
    // Claims whose numbers the hook already states are not repeated.
    assert.ok(!follow.some((t) => t.startsWith("4,210 trials")))
    assert.ok(follow.some((t) => t.includes("61%")))
    assert.ok(follow.some((t) => t.startsWith("How: ")))
  })

  test("hard-fails a claim tweet over 280", () => {
    const p = { ...project, claims: [{ id: "long", text: "z".repeat(281), value: 1, derivation: "", sourceIndex: 0 }] }
    assert.throws(() => draftThread(p), /over 280/)
  })

  test("THREAD.md round-trips and notes the editor and the URL rule", () => {
    const tweets = draftThread(project)
    const md = threadMarkdown(project, tweets, "2026-12-04")
    assert.match(md, /editor agent sharpens it/)
    assert.match(md, /URLs as 23 characters/)
    assert.match(md, new RegExp(`## 1/${tweets.length} \\(${tweetLength(tweets[0])} chars\\)`))
    assert.deepEqual(parseThread(md), tweets)
  })
})

describe("helpers", () => {
  test("reads PNG sizes", () => {
    const buf = Buffer.alloc(24)
    buf.write("\x89PNG\r\n\x1a\n", 0, "latin1")
    buf.writeUInt32BE(1600, 16)
    buf.writeUInt32BE(900, 20)
    assert.deepEqual(pngSize(buf), { width: 1600, height: 900 })
    assert.throws(() => pngSize(Buffer.from("nope")))
  })

  test("concat list holds each frame until the next and repeats the last", () => {
    const list = concatList([{ file: "a.jpg", t: 10 }, { file: "b.jpg", t: 10.5 }], 12)
    assert.equal(list, "ffconcat version 1.0\nfile 'a.jpg'\nduration 0.5000\nfile 'b.jpg'\nduration 1.5000\nfile 'b.jpg'\n")
  })

  test("lookup example comes from the hint", () => {
    assert.equal(exampleFromHint("Type a London borough: Hackney, Croydon, Camden…"), "Hackney")
    assert.equal(exampleFromHint("Postcode district: SW1A…"), "SW1A")
    assert.equal(exampleFromHint(""), undefined)
  })

  test("parses arguments", () => {
    assert.deepEqual(parseArgs(["7", "--no-video", "--base", "http://localhost:3000"]), {
      video: false,
      force: false,
      webpack: false,
      base: "http://localhost:3000",
      target: "7",
    })
    assert.throws(() => parseArgs([]))
    assert.throws(() => parseArgs(["7", "--bogus"]))
  })
})
