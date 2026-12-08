#!/usr/bin/env node
/**
 * pnpm assets <slug> [--base <url>] [--no-video] [--force] [--webpack]
 *
 * Social assets for one project, into projects/<dir>/assets/:
 *   og.png        1200×630   /trends/<slug>/card           (og:image, X summary card)
 *   hero.png      1600×900   /trends/<slug>/card/hero      (attach to the hook tweet)
 *   portrait.png  1080×1350  /trends/<slug>/card/portrait  (4:5, more of the feed)
 *   alt.txt       project.json card.alt, the alt text for all three
 *   interaction.mp4  10–20 s screen recording (gitignored), unless --no-video
 * and drafts THREAD.md in the project folder (never overwrites one without
 * --force).
 *
 * Server: --base <url> uses a running site (e.g. http://localhost:3000 or a
 * preview URL). Without it, the script runs gen-registry and starts
 * `next dev` on a free port, and stops it (and only it) at the end. If a dev
 * server for this folder is already running, Next refuses a second one and
 * names the first; the script then uses that one and leaves it running.
 * Dev rather than build + start: one build takes minutes, and dev renders
 * the six routes it needs in seconds. --webpack passes --webpack to next dev
 * (Turbopack can't start from some deep Windows paths, such as agent
 * worktrees). The dev-tools badge is hidden in the recording.
 *
 * Recording: Chrome (Playwright, channel "chrome": the installed browser, no
 * download) at 432×540 CSS px and device scale 2.5, so 1080×1350: the
 * story's phone layout, at the 4:5 size that takes the most room in X's
 * mobile feed (X plays 4:5 video inline; a 16:9 desktop capture shrinks to a
 * strip there). prefers-reduced-motion is no-preference, so motion plays.
 * Frames come from Chrome's screencast (JPEG, q92) with their timestamps,
 * then ffmpeg (on PATH) writes H.264, yuv420p, +faststart, 30 fps.
 * The script: projects/<dir>/record.mjs if present, else
 * kit/cli/record/<template>.mjs; both export default async (page, ctx).
 */
import { execFileSync, spawn } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { findNumbers } from "./check.mjs"
import { findProject, readJson, ROOT, today } from "./lib.mjs"

const HERE = dirname(fileURLToPath(import.meta.url))
export const SITE = "https://keymetrics.world"

/* ------------------------------------------------------------------ */
/* Thread drafter                                                       */
/* ------------------------------------------------------------------ */

export const TWEET_MAX = 280
export const HOOK_TARGET = 200
export const URL_LENGTH = 23

/**
 * Length as X counts it, for Latin text: every URL is 23 characters, other
 * text counts code points (an emoji is 2, as X weights it).
 */
export function tweetLength(text) {
  let n = 0
  const rest = text.replace(/https?:\/\/\S+/g, () => {
    n += URL_LENGTH
    return ""
  })
  for (const ch of rest) n += /\p{Extended_Pictographic}/u.test(ch) ? 2 : 1
  return n
}

const sentence = (s) => {
  const t = s.trim()
  return /[.!?…:]$/.test(t) ? t : t + "."
}

/** Sentences of `text` that fit in `max`, whole sentences only. */
function fitSentences(text, max) {
  const parts = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [text]
  let out = ""
  for (const p of parts) {
    const next = (out + p).trim()
    if (tweetLength(next) > max) break
    out = next + " "
  }
  return out.trim()
}

/** The hook tweet: the number (card.big) and the hook, under 200 when it can be. */
export function hookTweet(p) {
  const c = p.card
  const number = `${c.big}${c.suffix ?? ""}`
  const cardLine = sentence(`${c.before} ${number} ${c.after}`)
  const hook = sentence(p.hook)
  const candidates = [`${cardLine}\n\n${hook}`, ...(hook.includes(c.big) ? [hook] : []), cardLine]
  const fit = candidates.find((t) => tweetLength(t) <= HOOK_TARGET) ?? candidates.find((t) => tweetLength(t) <= TWEET_MAX)
  if (!fit) throw new Error(`hook tweet is over ${TWEET_MAX} characters even as the card line alone (${tweetLength(cardLine)}): shorten card.before/after`)
  return fit
}

/**
 * Draft the thread: hook tweet, 4–6 follow-ups from the claims and methods
 * (and the source), then the title, 0xTrends and the link. Throws if any tweet is
 * over 280 characters. Returns an array of tweet strings.
 */
export function draftThread(p, { site = SITE } = {}) {
  const tweets = [hookTweet(p)]
  const said = (t) => tweets.some((x) => x.includes(t))
  const follow = []
  for (const c of p.claims ?? []) {
    const text = sentence(c.text)
    if (said(text) || follow.includes(text)) continue
    // Skip a claim whose numbers the hook tweet already states.
    const nums = findNumbers(text).map((n) => n.raw)
    if (nums.length && nums.every((n) => tweets[0].includes(n))) continue
    if (follow.length >= 4) break
    if (tweetLength(text) > TWEET_MAX) throw new Error(`claim "${c.id}" text is over ${TWEET_MAX} characters`)
    follow.push(text)
  }
  const methods = fitSentences(p.methods ?? "", TWEET_MAX - 10)
  if (methods) follow.push(`How: ${methods}`)
  const s = p.sources?.[0]
  if (s && follow.length < 6) {
    const src = sentence(`Data: ${s.name} (${s.period}), ${s.licence}`)
    if (tweetLength(src) <= TWEET_MAX) follow.push(src)
  }
  tweets.push(...follow.slice(0, 6))
  tweets.push(`0xTrends: ${p.title}\n\n${site}/trends/${p.slug}`)
  for (const [i, t] of tweets.entries())
    if (tweetLength(t) > TWEET_MAX) throw new Error(`tweet ${i + 1} is ${tweetLength(t)} characters, over ${TWEET_MAX}:\n${t}`)
  return tweets
}

export function threadMarkdown(p, tweets, date = today()) {
  const n = tweets.length
  const lines = [
    `<!-- Draft from pnpm assets on ${date}. The editor agent sharpens it before`,
    `     posting: tighten the hook, check every number against FACTCHECK.md, keep`,
    `     the link last. Lengths count URLs as ${URL_LENGTH} characters; X's limit is ${TWEET_MAX}. -->`,
    `# Thread: ${p.title}`,
    "",
  ]
  tweets.forEach((t, i) => {
    lines.push(`## ${i + 1}/${n} (${tweetLength(t)} chars)`)
    if (i === 0) lines.push(`<!-- attach: assets/hero.png or assets/interaction.mp4; alt text in assets/alt.txt -->`)
    lines.push("", t, "")
  })
  return lines.join("\n")
}

/** Parse THREAD.md back into tweets (for checks and tests). */
export function parseThread(md) {
  return md
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/^## \d+\/\d+.*$/m)
    .slice(1)
    .map((t) => t.trim())
    .filter(Boolean)
}

/* ------------------------------------------------------------------ */
/* Server                                                               */
/* ------------------------------------------------------------------ */

export function freePort() {
  return new Promise((ok, fail) => {
    const s = createServer()
    s.unref()
    s.on("error", fail)
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address()
      s.close(() => ok(port))
    })
  })
}

async function waitFor(url, ms, isAlive) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (isAlive && !isAlive()) throw new Error("the dev server exited")
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(120000) })
      if (r.status < 500) return r.status
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  throw new Error(`${url} didn't answer within ${ms / 1000}s`)
}

function killTree(child) {
  if (!child || child.exitCode !== null) return
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" })
    } catch {
      // already gone
    }
  } else {
    try {
      process.kill(-child.pid, "SIGTERM")
    } catch {
      child.kill("SIGTERM")
    }
  }
}

/** A base URL that serves the site, and stop() for the server this script started (if any). */
async function ensureServer({ base, webpack }, slug) {
  if (base) {
    await waitFor(new URL(`/trends/${slug}`, base).href, 15000)
    return { base: base.replace(/\/$/, ""), stop: () => {}, started: false }
  }
  execFileSync(process.execPath, [join(ROOT, "kit/project/gen-registry.mjs")], { cwd: ROOT, stdio: "inherit" })
  const port = await freePort()
  const nextBin = join(ROOT, "node_modules", "next", "dist", "bin", "next")
  const args = [nextBin, "dev", "--port", String(port), ...(webpack ? ["--webpack"] : [])]
  const child = spawn(process.execPath, args, {
    cwd: ROOT,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
    windowsHide: true,
  })
  let log = ""
  const onData = (d) => (log += d)
  child.stdout.on("data", onData)
  child.stderr.on("data", onData)
  const alive = () => child.exitCode === null
  // Next 16 allows one dev server per folder; if one is running it says so and exits.
  const existing = await new Promise((ok) => {
    const t0 = Date.now()
    const tick = () => {
      if (/Another next dev server is already running/.test(log)) {
        const m = /Local:\s+(http\S+)/g
        const urls = [...log.matchAll(m)].map((x) => x[1])
        return ok(urls.find((u) => !u.endsWith(`:${port}`)) ?? null)
      }
      if (/Ready in|✓ Ready/.test(log) || !alive() || Date.now() - t0 > 60000) return ok(undefined)
      setTimeout(tick, 200)
    }
    tick()
  })
  if (existing) {
    console.log(`assets: using the dev server already running at ${existing}`)
    killTree(child)
    await waitFor(`${existing}/trends/${slug}`, 180000)
    return { base: existing, stop: () => {}, started: false }
  }
  if (!alive()) throw new Error(`next dev exited:\n${log.slice(-2000)}`)
  const url = `http://localhost:${port}`
  console.log(`assets: started next dev at ${url} (pid ${child.pid})`)
  try {
    await waitFor(`${url}/trends/${slug}`, 300000, alive)
  } catch (e) {
    killTree(child)
    throw new Error(`${e.message}\n${log.slice(-2000)}`)
  }
  return { base: url, stop: () => killTree(child), started: true }
}

/* ------------------------------------------------------------------ */
/* Cards                                                                */
/* ------------------------------------------------------------------ */

export const CARDS = [
  { file: "og.png", path: "card", width: 1200, height: 630 },
  { file: "hero.png", path: "card/hero", width: 1600, height: 900 },
  { file: "portrait.png", path: "card/portrait", width: 1080, height: 1350 },
]

/** Width and height from a PNG's IHDR. */
export function pngSize(buf) {
  if (buf.length < 24 || buf.toString("ascii", 1, 4) !== "PNG") throw new Error("not a PNG")
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

async function saveCards(base, p, outDir) {
  const out = []
  for (const c of CARDS) {
    const url = `${base}/trends/${p.slug}/${c.path}`
    const res = await fetch(url, { signal: AbortSignal.timeout(180000) })
    if (!res.ok) throw new Error(`GET ${url}: ${res.status}`)
    const buf = Buffer.from(await res.arrayBuffer())
    const { width, height } = pngSize(buf)
    if (width !== c.width || height !== c.height) throw new Error(`${url} is ${width}×${height}, expected ${c.width}×${c.height}`)
    writeFileSync(join(outDir, c.file), buf)
    out.push({ file: c.file, width, height, bytes: buf.length })
  }
  writeFileSync(join(outDir, "alt.txt"), p.card.alt.trim() + "\n")
  return out
}

/* ------------------------------------------------------------------ */
/* Recording                                                            */
/* ------------------------------------------------------------------ */

export const VIDEO = { width: 1080, height: 1350, viewport: { width: 432, height: 540 }, scale: 2.5, fps: 30, min: 10, max: 20 }

/** ffconcat list for frames with timestamps (seconds), the last held until `end`. */
export function concatList(frames, end) {
  const lines = ["ffconcat version 1.0"]
  frames.forEach((f, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].t : end
    lines.push(`file '${f.file}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`)
  })
  // The concat demuxer drops the last duration unless the file repeats.
  if (frames.length) lines.push(`file '${frames.at(-1).file}'`)
  return lines.join("\n") + "\n"
}

async function recordVideo(base, proj, p, outFile) {
  const { chromium } = await import("@playwright/test")
  const overrideFile = join(proj.dir, "record.mjs")
  const scriptFile = existsSync(overrideFile) ? overrideFile : join(HERE, "record", `${p.template}.mjs`)
  const script = (await import(pathToFileURL(scriptFile).href)).default
  const { makeContext } = await import(pathToFileURL(join(HERE, "record", "helpers.mjs")).href)
  const work = mkdtempSync(join(tmpdir(), `kit-rec-${p.slug}-`))
  const browser = await chromium.launch({ channel: "chrome", headless: true })
  try {
    const context = await browser.newContext({
      viewport: VIDEO.viewport,
      deviceScaleFactor: VIDEO.scale,
      reducedMotion: "no-preference",
      colorScheme: "light",
    })
    // Hide Next's dev-tools badge and any scrollbar, on every page the
    // recording visits (a lookup result is a navigation).
    await context.addInitScript(() => {
      const css = "nextjs-portal{display:none!important}::-webkit-scrollbar{display:none}"
      document.addEventListener("DOMContentLoaded", () => {
        const s = document.createElement("style")
        s.textContent = css
        document.head.append(s)
      })
    })
    const page = await context.newPage()
    await page.goto(`${base}/trends/${p.slug}`, { waitUntil: "networkidle", timeout: 180000 })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(800)
    const cdp = await context.newCDPSession(page)
    const frames = []
    let n = 0
    cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
      const file = `f${String(n++).padStart(5, "0")}.jpg`
      writeFileSync(join(work, file), Buffer.from(data, "base64"))
      frames.push({ file, t: metadata.timestamp })
      await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {})
    })
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: VIDEO.width, maxHeight: VIDEO.height, everyNthFrame: 1 })
    const t0 = Date.now() / 1000
    await script(page, makeContext(page, p))
    const t1 = Date.now() / 1000
    await cdp.send("Page.stopScreencast")
    await page.waitForTimeout(300)
    if (!frames.length) throw new Error("the screencast produced no frames")
    // Screencast timestamps are wall-clock seconds; start the film at the first frame.
    const start = Math.min(frames[0].t, t0)
    frames[0].t = start
    let end = Math.max(t1, frames.at(-1).t + 0.1)
    const seconds = end - start
    if (seconds < VIDEO.min) end = start + VIDEO.min
    if (seconds > VIDEO.max) console.warn(`assets: the script ran ${seconds.toFixed(1)} s; the video is cut to ${VIDEO.max} s`)
    writeFileSync(join(work, "list.txt"), concatList(frames, end))
    execFileSync(
      "ffmpeg",
      [
        "-y", "-loglevel", "error",
        "-f", "concat", "-safe", "0", "-i", join(work, "list.txt"),
        "-t", String(VIDEO.max),
        // JPEG frames are full range; convert to TV range so the output is plain yuv420p, not yuvj420p.
        "-vf", `scale=${VIDEO.width}:${VIDEO.height}:flags=lanczos:in_range=full:out_range=tv,fps=${VIDEO.fps},format=yuv420p`,
        "-pix_fmt", "yuv420p", "-color_range", "tv",
        "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-profile:v", "high",
        "-movflags", "+faststart", "-an",
        outFile,
      ],
      { stdio: ["ignore", "inherit", "inherit"] }
    )
    return { frames: frames.length, script: scriptFile }
  } finally {
    await browser.close()
    rmSync(work, { recursive: true, force: true })
  }
}

function probeDuration(file) {
  try {
    return Number(
      execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file], { encoding: "utf8" }).trim()
    )
  } catch {
    return NaN
  }
}

/* ------------------------------------------------------------------ */
/* CLI                                                                  */
/* ------------------------------------------------------------------ */

export function parseArgs(argv) {
  const o = { video: true, force: false, webpack: false }
  const rest = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--no-video") o.video = false
    else if (a === "--force") o.force = true
    else if (a === "--webpack") o.webpack = true
    else if (a === "--base") o.base = argv[++i]
    else if (a.startsWith("--")) throw new Error(`Unknown option ${a}`)
    else rest.push(a)
  }
  if (rest.length !== 1) throw new Error("Usage: pnpm assets <slug> [--base <url>] [--no-video] [--force] [--webpack]")
  o.target = rest[0]
  return o
}

const kb = (n) => `${Math.round(n / 1024)} KB`

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const proj = findProject(opts.target)
  const p = readJson(join(proj.dir, "project.json"))
  const outDir = join(proj.dir, "assets")
  mkdirSync(outDir, { recursive: true })

  // The thread first: it needs no server, and a bad hook should fail fast.
  const threadFile = join(proj.dir, "THREAD.md")
  const tweets = draftThread(p)
  if (existsSync(threadFile) && !opts.force) console.log("assets: THREAD.md exists; left as is (--force to redraft)")
  else {
    writeFileSync(threadFile, threadMarkdown(p, tweets))
    console.log(`assets: drafted THREAD.md, ${tweets.length} tweets (hook ${tweetLength(tweets[0])} chars)`)
  }

  const server = await ensureServer(opts, p.slug)
  const stop = () => server.stop()
  process.on("SIGINT", () => {
    stop()
    process.exit(130)
  })
  try {
    for (const c of await saveCards(server.base, p, outDir))
      console.log(`assets: ${c.file} ${c.width}×${c.height} ${kb(c.bytes)}`)
    console.log("assets: alt.txt")
    if (opts.video) {
      const mp4 = join(outDir, "interaction.mp4")
      const r = await recordVideo(server.base, proj, p, mp4)
      console.log(
        `assets: interaction.mp4 ${VIDEO.width}×${VIDEO.height} ${probeDuration(mp4).toFixed(1)} s ${kb(statSync(mp4).size)} (${r.frames} frames, ${r.script.replace(ROOT, "").replace(/\\/g, "/").replace(/^\//, "")})`
      )
    }
  } finally {
    stop()
  }
  console.log(`assets: done → projects/${proj.name}/assets/`)
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().then(
    (code) => process.exit(code),
    (e) => {
      console.error(`assets: ${e.message}`)
      process.exit(1)
    }
  )
}

