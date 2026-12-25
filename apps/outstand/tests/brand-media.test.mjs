import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { test } from "node:test"
import { media } from "../src/adapters/server/media.server.ts"
import { readSite } from "../src/adapters/server/websiteImport.server.ts"
import { isVideoSource, videoLimit } from "../src/domain/media.ts"
import { database } from "./database.mjs"

function website(url) {
  return new Request("http://localhost/api/site", { method: "POST", body: JSON.stringify({ url }) })
}

await test("homepage import extracts only safe branding details from the provider response", async (t) => {
  const stub = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.firecrawl.dev/v2/scrape")
    assert.deepEqual(JSON.parse(options.body), {
      url: "https://organization.example",
      formats: ["markdown", "branding"],
      onlyMainContent: true
    })

    return Response.json({
      data: {
        metadata: { title: "Coffee", description: "Every roast has a story." },
        markdown: "## [Our story](/about)",
        branding: {
          images: { logo: "/images/coffee.png" },
          colors: { primary: "#ABC", accent: "#aabbcc", secondary: "rgb(12, 0, 255)", bad: "red" },
          personality: { tone: "Warm, clear" }
        }
      }
    })
  })

  const res = await readSite(website("https://organization.example/private?code=secret"), {})
  assert.deepEqual(await res.json(), {
    title: "Coffee",
    text: "Our story",
    voice: "Use a warm, clear voice. Every roast has a story.",
    tones: ["Warm", "clear"],
    logo: "https://organization.example/images/coffee.png",
    colors: ["#aabbcc", "#0c00ff"]
  })

  for (const url of [
    "http://site.example",
    "https://localhost",
    "https://host.internal",
    "https://user:pass@site.example",
    "https://127.0.0.1"
  ]) {
    assert.equal((await readSite(website(url), {})).status, 400)
  }

  assert.equal(stub.mock.callCount(), 1)
})

await test("off-site logo URLs are ignored and blank imports are rejected", async (t) => {
  const url = "https://organization.example"

  const stub = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: { markdown: "Coffee", branding: { logo: "https://other.example/x.png" } } })
  )

  assert.equal((await (await readSite(website(url), {})).json()).logo, undefined)
  stub.mock.mockImplementation(async () => Response.json({ data: {} }))
  assert.equal((await readSite(website(url), {})).status, 502)
})

await test("video uploads enforce file format and size, stream byte ranges and isolate organizations", async (t) => {
  const { db, sql } = database()
  t.after(() => sql.close())
  sql.exec("INSERT INTO organizations VALUES('organization',0,'version','{}')")

  const send = (body, mime) =>
    media(
      new Request("http://localhost/api/media", { method: "POST", headers: { "Content-Type": mime }, body }),
      db,
      "organization",
      new Headers(),
      "workspaceId"
    )

  const clip = await readFile(new URL("../public/art/behind-the-bar.webm", import.meta.url))
  assert.equal((await send(clip, "video/mp4")).status, 415)
  assert.equal((await send(new Uint8Array(videoLimit + 1), "video/webm")).status, 413)
  const bytes = Buffer.concat([clip, clip])
  const { src } = await (await send(bytes, "video/webm")).json()
  assert.ok(isVideoSource(src))
  assert.ok(!isVideoSource("https://site.example/clip.webm"))

  const get = (range, organizationId = "organization") =>
    media(
      new Request("http://localhost" + src, { headers: range ? { Range: range } : {} }),
      db,
      organizationId,
      new Headers(),
      "workspaceId"
    )

  assert.equal((await get(null, "another")).status, 404)
  const part = await get("bytes=999995-1000005")
  assert.equal(part.status, 206)
  assert.equal(part.headers.get("Content-Range"), "bytes 999995-1000005/" + bytes.length)
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), bytes.subarray(999995, 1000006))
  assert.deepEqual(Buffer.from(await (await get("bytes=-17")).arrayBuffer()), bytes.subarray(-17))
  assert.equal((await get("bytes=8-4")).status, 416)
  assert.deepEqual(Buffer.from(await (await get()).arrayBuffer()), bytes)
})
