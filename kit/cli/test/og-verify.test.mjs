/**
 * The OG verifier against a local HTTP server (no network). The same module
 * was also run by hand against `next start` on the real build (see report).
 */
import { createServer } from "node:http"
import { after, before, describe, test } from "node:test"
import assert from "node:assert/strict"

import { metaTags, pngSize, verifyOg } from "../og-verify.mjs"

/** The first 24 bytes of a PNG: signature, IHDR length and type, width, height. */
function pngHead(w, h) {
  const b = Buffer.alloc(33)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0)
  b.writeUInt32BE(13, 8)
  b.write("IHDR", 12, "latin1")
  b.writeUInt32BE(w, 16)
  b.writeUInt32BE(h, 20)
  return b
}

const page = (img, extra = "") => `<!DOCTYPE html><html><head>
<meta property="og:title" content="Rents &amp; pay"/>
<meta property="og:image" content="https://keymetrics.world${img}"/>
<meta property="og:image:alt" content="A chart of rents"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:image" content="https://keymetrics.world${img}"/>${extra}
</head><body></body></html>`

let server, origin
before(async () => {
  server = createServer((req, res) => {
    const routes = {
      "/good": [200, "text/html", page("/good/card")],
      "/good/card": [200, "image/png", pngHead(1200, 630)],
      "/small": [200, "text/html", page("/small/card")],
      "/small/card": [200, "image/png", pngHead(1200, 600)],
      "/jpeg": [200, "text/html", page("/jpeg/card")],
      "/jpeg/card": [200, "image/jpeg", Buffer.from([0xff, 0xd8, 0xff])],
      "/gone": [200, "text/html", page("/gone/card")],
      "/bare": [200, "text/html", "<html><head><title>x</title></head></html>"],
      "/summary": [200, "text/html", page("/good/card").replace("summary_large_image", "summary")],
    }
    const [status, type, body] = routes[req.url] ?? [404, "text/plain", "not found"]
    res.writeHead(status, { "content-type": type })
    res.end(body)
  })
  await new Promise((r) => server.listen(0, "127.0.0.1", r))
  origin = `http://127.0.0.1:${server.address().port}`
})
after(() => server.close())

describe("og-verify", () => {
  test("parses meta tags in any attribute order, with entities", () => {
    const t = metaTags(`<meta content="b &amp; c" property="og:title"><meta name='twitter:card' content='x'>`)
    assert.deepEqual(t, { "og:title": "b & c", "twitter:card": "x" })
  })

  test("reads PNG size from IHDR", () => {
    assert.deepEqual(pngSize(pngHead(1200, 630)), { width: 1200, height: 630 })
    assert.equal(pngSize(Buffer.from("not a png at all, no no no")), null)
  })

  test("a good page passes (images rebased to the local origin)", async () => {
    const r = await verifyOg(`${origin}/good`, { origin })
    assert.deepEqual(r.failures, [])
    assert.equal(r.ok, true)
    assert.equal(r.tags["og:title"], "Rents & pay")
    assert.deepEqual(r.images, [{ url: `${origin}/good/card`, status: 200, type: "image/png", width: 1200, height: 630 }])
  })

  test("wrong size, wrong type, 404 image, missing tags and wrong card type fail", async () => {
    assert.match((await verifyOg(`${origin}/small`, { origin })).failures.join(), /1200×600, not 1200×630/)
    const jpeg = (await verifyOg(`${origin}/jpeg`, { origin })).failures.join()
    assert.match(jpeg, /image\/jpeg, not image\/png/)
    assert.match(jpeg, /not a PNG/)
    assert.match((await verifyOg(`${origin}/gone`, { origin })).failures.join(), /returned 404/)
    const bare = await verifyOg(`${origin}/bare`, { origin })
    assert.deepEqual(bare.failures, [
      "og:title missing",
      "og:image missing",
      "og:image:alt missing",
      "twitter:card missing",
      "twitter:image missing",
    ])
    assert.match((await verifyOg(`${origin}/summary`, { origin })).failures.join(), /not summary_large_image/)
  })

  test("an unreachable page is a failure, not a throw", async () => {
    const r = await verifyOg("http://127.0.0.1:1/nothing")
    assert.equal(r.ok, false)
    assert.match(r.failures[0], /could not be fetched/)
  })
})
