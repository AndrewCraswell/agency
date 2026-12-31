import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { test } from "node:test"
import { chromium } from "@playwright/test"
import { capture, openView, requireSandbox, sandbox as baseURL } from "./view.mjs"

async function localPage(t) {
  await requireSandbox()
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const page = await browser.newPage({ baseURL, reducedMotion: "reduce" })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  t.after(() => assert.deepEqual(errors, []))

  return page
}

function button(page, name) {
  return page.getByRole("button", { name, exact: true })
}

async function documentFor(page) {
  const response = await page.request.get("/api/organization")
  assert.equal(response.status(), 200)

  return (await response.json()).document
}

async function chooseFile(page, action, photo) {
  const buffer = await readFile(new URL("../public/art/" + photo, import.meta.url))
  const opening = page.waitForEvent("filechooser")
  await button(page, action).click()
  const chooser = await opening
  await chooser.setFiles({ name: "Spring roast.jpg", mimeType: "image/jpeg", buffer })
}

await test("source links survive reload and reimporting a local revision preserves the initial copy", async (t) => {
  const page = await localPage(t)
  await openView(page, "10.04")
  await page.getByRole("combobox", { name: "Workspace", exact: true }).selectOption({ label: "Northwind Coffee" })
  await button(page, "Upload").waitFor()
  await button(page, "Import files").press("Enter")
  const dialog = page.getByRole("dialog")
  await button(dialog, "Choose from Google Drive").waitFor()
  await capture(page, "10.05-sources")
  await button(dialog, "Choose from Google Drive").press("Enter")
  await button(dialog, "Add folder").waitFor()
  await capture(page, "10.05-drive")
  await button(dialog, "Back to previous step").click()
  assert.ok(await button(dialog, "Choose from Google Drive").evaluate((button) => document.activeElement === button))
  await button(dialog, "Connect Canva").click()
  await button(dialog, "Connect sandbox").click()
  await button(dialog, "Add files").waitFor()
  await button(dialog, "Back to previous step").click()
  await button(dialog, "Choose from Canva").waitFor()
  await button(dialog, "Dropbox folder").click()
  await chooseFile(page, "Add files", "BmQtU.jpg")
  await button(page, "Import (1)").waitFor()
  await capture(page, "10.05-local-selection")
  await button(page, "Import (1)").press("Enter")
  await button(page, "View Spring roast.jpg").waitFor()
  await page.reload()
  await page.getByRole("combobox", { name: "Media source" }).selectOption("Dropbox")
  await button(page, "View Spring roast.jpg").click()
  await dialog.getByText(/Imported version 1/).waitFor()
  await capture(page, "10.04-import-details")
  await button(dialog, "View source").click()
  assert.equal(await button(dialog, "Reimport").isDisabled(), true)
  await chooseFile(page, "Update source for Spring roast.jpg", "Ipxza.jpg")
  await dialog.getByText(/Version 2 available/).waitFor()
  await capture(page, "10.04-updated-source")
  await button(dialog, "Reimport").click()
  await button(page, "View Spring roast.jpg (v2)").waitFor()
  const after = await documentFor(page)
  const versions = after.media.filter((asset) => asset.origin?.provider === "Dropbox")
  assert.equal(versions.length, 2)
  assert.equal(versions[0].origin.id, versions[1].origin.id)
  assert.notEqual(versions[0].src, versions[1].src)
  assert.notEqual(versions[0].id, versions[1].id)
  await page.getByRole("searchbox", { name: "Search media" }).fill("dropbox")
  await page.getByRole("tab", { name: "List" }).click()
  await button(page, "View Spring roast.jpg").waitFor()
  await capture(page, "10.04-source-history")
  await page.getByRole("tab", { name: "Grid" }).click()
  const pin = button(page, "Pin Spring roast.jpg")
  await pin.press("Enter")
  assert.equal(await pin.getAttribute("aria-pressed"), "true")
  await button(page, "Undo").click()
  assert.equal(await pin.getAttribute("aria-pressed"), "false")
})

await test("photo edits keep independent history and export every changed photo without modifying saved posts", async (t) => {
  const page = await localPage(t)
  await openView(page, "03.05")
  const initial = await documentFor(page)
  await button(page, "Square crop").press("Enter")
  assert.equal(await page.getByLabel("Crop ratio").inputValue(), "1:1 Square")
  await button(page, "Undo").click()
  await button(page, "Crop").click()
  const preview = page.locator("main canvas")
  await page.getByLabel("Crop ratio").selectOption("1:1 Square")
  assert.equal(await preview.getAttribute("height"), "1080")
  await button(page, "Rotate right").press("Enter")
  await page.getByText("90°", { exact: true }).waitFor()
  await page.keyboard.press("Control+z")
  await page.getByText("0°", { exact: true }).waitFor()
  await page.keyboard.press("Control+Shift+z")
  await page.getByText("90°", { exact: true }).waitFor()
  await button(page, "Flip").click()
  await capture(page, "03.05-crop")
  await button(page, "Photo 2").click()
  assert.equal(await button(page, "Flip").getAttribute("aria-pressed"), "false")
  await button(page, "Adjust").click()
  await page.getByRole("slider").nth(1).press("ArrowRight")
  await page.getByText("101%", { exact: true }).waitFor()
  await capture(page, "03.05-adjust")
  await button(page, "Filters").click()
  await page.getByLabel("Color filter").selectOption("Vivid")
  await button(page, "Text").click()
  await page.getByLabel("Overlay text").fill("Summer hours")
  await capture(page, "03.05-text")
  await button(page, "Photo 1").click()
  await button(page, "Crop").click()
  assert.equal(await button(page, "Flip").getAttribute("aria-pressed"), "true")
  await page.setViewportSize({ width: 1024, height: 768 })
  await capture(page, "03.05-smaller-desktop")
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await capture(page, "03.05-compact")
  await page.setViewportSize({ width: 1440, height: 960 })
  await button(page, "Save changes").click()
  await button(page, "Edit media").waitFor()
  const after = await documentFor(page)
  assert.deepEqual(after.posts, initial.posts)
  const additions = after.media.filter((asset) => !initial.media.some((old) => old.id === asset.id))
  assert.equal(additions.length, 2)

  const dimensions = await page.evaluate(
    async (srcs) =>
      Promise.all(
        srcs.map(async (src) => {
          const image = new Image()
          image.src = src
          await image.decode()

          return [image.naturalWidth, image.naturalHeight]
        })
      ),
    additions.map((asset) => asset.src)
  )

  assert.deepEqual(
    dimensions.sort((a, b) => a[1] - b[1]),
    [
      [1080, 1080],
      [1080, 1350]
    ]
  )
})

await test("video quick edits can be undone or reapplied with the keyboard", async (t) => {
  const page = await localPage(t)
  await openView(page, "03.06")
  const ratio = page.getByLabel("Crop ratio")
  const initial = await ratio.inputValue()
  await button(page, "Square crop").press("Enter")
  assert.equal(await ratio.inputValue(), "1:1 Square")
  await button(page, "Undo").press("Enter")
  assert.equal(await ratio.inputValue(), initial)
  await button(page, "Redo").press("Enter")
  assert.equal(await ratio.inputValue(), "1:1 Square")
  await capture(page, "03.06-quick")
})
