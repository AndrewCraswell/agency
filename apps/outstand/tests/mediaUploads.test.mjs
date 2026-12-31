import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { test } from "node:test"
import { chromium } from "@playwright/test"
import { media } from "../src/adapters/server/media.server.ts"
import { addMedia } from "../src/application/library.ts"
import { imageLimit, imageSourceLimit, mediaError } from "../src/domain/media.ts"
import { database } from "./database.mjs"
import { capture, openView, requireSandbox, sandbox as baseURL } from "./view.mjs"

const photo = await readFile(new URL("../public/art/BmQtU.jpg", import.meta.url))

await test("image selection allows large originals while the storage endpoint enforces actual bytes and format", async (t) => {
  const { db, sql } = database()
  t.after(() => sql.close())
  sql.exec("INSERT INTO organizations VALUES('organization',0,'version','{}')")

  function send(body, mime = "image/jpeg", workspace = "first", headers = {}) {
    return media(
      new Request("http://localhost/api/media", {
        method: "POST",
        headers: { "Content-Type": mime, ...headers },
        body
      }),
      db,
      "organization",
      new Headers(),
      workspace
    )
  }

  assert.equal(mediaError("image/jpeg", imageSourceLimit, "source"), "")
  assert.match(mediaError("image/jpeg", imageSourceLimit + 1, "source"), /25 MB/)
  assert.match(mediaError("image/png", imageLimit + 1, "storage"), /1.5 MB/)
  assert.equal(
    (await send(new Uint8Array(imageLimit + 1), "image/jpeg", "first", { "Content-Length": "32" })).status,
    413
  )
  assert.equal((await send(photo, "image/png")).status, 415)
  assert.equal((await send(photo, "image/svg+xml")).status, 415)
  assert.equal((await send(new Uint8Array())).status, 415)
  assert.equal(sql.prepare("SELECT count(*) AS n FROM uploads").get().n, 0)

  const still = await (await send(photo)).json()
  assert.deepEqual(await (await send(photo)).json(), still)
  assert.notEqual((await (await send(photo, "image/jpeg", "second")).json()).src, still.src)
  const clip = await readFile(new URL("../public/art/behind-the-bar.webm", import.meta.url))
  const video = await (await send(clip, "video/webm")).json()
  assert.deepEqual(await (await send(clip, "video/webm")).json(), video)
  assert.equal(sql.prepare("SELECT count(*) AS n FROM uploads").get().n, 3)
  assert.equal(sql.prepare("SELECT count(*) AS n FROM media_access").get().n, 3)
  assert.equal(sql.prepare("SELECT sum(length(content)) AS size FROM upload_chunks").get().size, clip.length)
})

await test("reusing an upload preserves the original identity, metadata and folder", () => {
  const w = { media: [] }

  const first = {
    id: "existing",
    workspaceId: "coffee",
    src: "/api/media/a.jpg",
    name: "Coffee",
    folder: "Seasonal",
    alt: "Latte",
    pinned: true
  }

  assert.equal(addMedia(w, first), first)
  assert.equal(addMedia(w, { ...first, id: "other", name: "New.jpg", alt: "", pinned: false }), first)
  assert.deepEqual(w.media, [first])
})

async function browserPage(t) {
  await requireSandbox()
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const page = await browser.newPage({ baseURL })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  t.after(() => assert.deepEqual(errors, []))

  return page
}

function button(page, name) {
  return page.getByRole("button", { name, exact: true })
}

async function northwind(page) {
  await openView(page, "10.04")
  await page.getByRole("combobox", { name: "Workspace", exact: true }).selectOption({ label: "Northwind Coffee" })
  await button(page, "Upload").waitFor()
  await page.getByText("Saving…", { exact: true }).waitFor({ state: "hidden" })
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("video")).every(
      (video) => video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !video.seeking
    )
  )
}

await test("library cancels a transfer, retries a server outage, resizes a large photo and reuses its saved card", async (t) => {
  const page = await browserPage(t)
  await northwind(page)
  await capture(page, "10.04")
  const input = page.getByLabel("Choose media")
  const file = { name: "Garden.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([photo, Buffer.alloc(imageLimit)]) }
  const pending = Promise.withResolvers()
  let attempt = 0

  await page.route("**/api/media?*", async (route) => {
    attempt++
    const bytes = route.request().postDataBuffer()
    assert.ok(bytes.length > 0 && bytes.length <= imageLimit)

    if (attempt === 1) {
      pending.resolve()

      return
    }

    if (attempt === 2) {
      await route.fulfill({ status: 503 })

      return
    }

    if (attempt === 3) {
      await route.fulfill({ status: 401 })

      return
    }

    await route.continue()
  })

  await input.setInputFiles(file)
  await page.getByRole("progressbar", { name: "Upload Garden.jpg" }).waitFor()
  await pending.promise
  await capture(page, "10.04-progress")
  await button(page, "Cancel upload").press("Enter")
  await page.getByText("Upload canceled", { exact: true }).waitFor()
  await button(page, "Retry").press("Enter")
  await page.getByText("Couldn’t upload the file. Try again.").waitFor()
  await capture(page, "10.04-retry")
  await button(page, "Retry").press("Enter")
  await page.getByText("Your session expired. Open another tab to sign in, then retry the upload.").waitFor()
  await capture(page, "10.04-expired")
  await button(page, "Retry").click()
  const card = button(page, "View Garden.jpg")
  await card.waitFor()
  await page.getByText("Saved to media library", { exact: true }).first().waitFor()
  assert.equal(attempt, 4)
  const src = await card.locator("img").getAttribute("src")
  const stored = await page.request.get(src)
  assert.equal(stored.status(), 200)
  assert.ok((await stored.body()).length <= imageLimit)
  await input.setInputFiles(file)
  await page.getByText("Already in the media library", { exact: true }).first().waitFor()
  await page.reload()
  await card.waitFor()
  assert.equal(await card.count(), 1)
  await capture(page, "10.04-saved")

  await input.setInputFiles({ name: "Vector.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") })
  await page.getByText("Choose a JPG, PNG, WebP, MP4 or WebM file.").waitFor()
  assert.equal(await button(page, "Retry").count(), 0)
  await button(page, "Dismiss upload").click()
  assert.equal(attempt, 5)
})

await test("the import dialog and composer upload to the library without overwriting an in-progress caption", async (t) => {
  const page = await browserPage(t)
  await northwind(page)
  await button(page, "Import files").click()
  await page.getByRole("dialog").waitFor()
  await capture(page, "10.05")
  const file = { name: "Sunrise.jpg", mimeType: "image/jpeg", buffer: photo }
  await page.getByRole("dialog").getByLabel("Choose media").setInputFiles(file)
  await button(page, "View Sunrise.jpg").waitFor()
  assert.equal(await page.getByRole("searchbox", { name: "Search media" }).inputValue(), file.name)

  await openView(page, "03.03")
  await capture(page, "03.03")
  await button(page, "Add media").press("Enter")
  await button(page, "Upload media").waitFor()
  await capture(page, "03.03-picker")
  const release = Promise.withResolvers()
  await page.route("**/api/media?*", async (route) => {
    await release.promise
    await route.continue()
  })
  await page.getByLabel("Choose media").setInputFiles(file)
  await button(page, "Cancel upload").waitFor()
  const caption = page.getByLabel("Shared caption")
  await caption.fill("Edited while uploading")
  release.resolve()
  await button(page, "Upload image").waitFor()
  assert.equal(await caption.inputValue(), "Edited while uploading")
  assert.equal(await button(page, "Sunrise.jpg").isDisabled(), true)
  await capture(page, "03.03-attached")
})

await test("a channel upload changes only its own photo list and retains its alt text", async (t) => {
  const page = await browserPage(t)
  await openView(page, "03.01")
  await capture(page, "03.01")
  await page.getByRole("tab", { name: "LinkedIn", exact: true }).click()
  await button(page, "Customize media").click()
  const photos = page.getByLabel(/^LinkedIn photo \d+ alt text$/)
  const before = await photos.count()
  await page.getByLabel("Choose media").setInputFiles({ name: "Festival.jpg", mimeType: "image/jpeg", buffer: photo })
  await photos.nth(before).fill("At the festival")
  await capture(page, "03.01-channel")
  await page.getByRole("tab", { name: "Shared", exact: true }).click()
  await page.getByRole("tab", { name: "LinkedIn", exact: true }).click()
  assert.equal(await photos.nth(before).inputValue(), "At the festival")
  await button(page, "Use shared media").click()
  await button(page, "Customize media").click()
  assert.equal(await photos.count(), before)
})

await test("a cover keeps its aspect ratio and transparency while a failed library save retries without retransmission", async (t) => {
  const page = await browserPage(t)
  await openView(page, "04.03")
  await page.getByRole("button", { name: /^(Add an optional cover|Change cover)$/ }).click()
  await button(page, "Upload image").waitFor()
  await capture(page, "04.03-picker")

  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas")
    canvas.width = 4800
    canvas.height = 2400
    const context = canvas.getContext("2d")
    context.fillStyle = "#006655"
    context.fillRect(500, 500, 3800, 1400)

    return canvas.toDataURL().split(",")[1]
  })

  let uploads = 0
  await page.route("**/api/media?*", async (route) => {
    uploads++
    await route.continue()
  })
  await page.route("**/api/organizations/**", (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.getByLabel("Choose media").setInputFiles({
    name: "Background.png",
    mimeType: "image/png",
    buffer: Buffer.concat([Buffer.from(png, "base64"), Buffer.alloc(imageLimit)])
  })
  await page.getByText("Couldn’t save to the library. Try again.").waitFor()
  await button(page, "Retry").click()
  await page.locator("#media-picker").waitFor({ state: "hidden" })
  const cover = page.locator('img[src^="/api/media/"]').first()
  await cover.waitFor()

  const dimensions = await cover.evaluate(async (image) => {
    await image.decode()
    const sample = document.createElement("canvas").getContext("2d")
    sample.drawImage(image, 0, 0)

    return [image.naturalWidth, image.naturalHeight, sample.getImageData(0, 0, 1, 1).data[3]]
  })

  assert.deepEqual(dimensions, [3200, 1600, 0])
  assert.equal(uploads, 1)
})
