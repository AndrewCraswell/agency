import assert from "node:assert/strict"
import catalog from "../src/catalog.json" with { type: "json" }

export const sandbox = "http://127.0.0.1:4137"

export async function requireSandbox() {
  const response = await fetch(sandbox + "/api/auth-status", { redirect: "error" })
  assert.equal(response.ok && (await response.json()).local, true, "Start the local Outstand sandbox first.")
}

export async function capture(page, name) {
  if (process.env.OUTSTAND_STATES) {
    await page.screenshot({ animations: "disabled", path: process.env.OUTSTAND_STATES + "/" + name + ".png" })
  }
}

export async function openView(page, id, { width, height } = catalog[id]) {
  const { path } = catalog[id]
  await page.setViewportSize({ width, height })
  await page.goto("/" + path, { waitUntil: "domcontentloaded" })
  await page.locator('[data-page="' + id + '"]').waitFor()

  await page.locator('[data-slot="content-placeholder"]').waitFor({ state: "detached" })

  if (id === "07.12") {
    await page.getByText("Opening results…", { exact: true }).waitFor({ state: "hidden" })
  }

  if (id === "06.08") {
    await page.getByLabel("Ad account", { exact: true }).waitFor()
  }

  if (id === "11.07") {
    await page.frameLocator('iframe[title="Invitation email"]').getByRole("heading", { level: 1 }).waitFor()
  }

  if (["06.07", "09.12", "09.15"].includes(id)) {
    await page
      .getByText(/^(Loading shared links|Checking link access|Loading delivery history)…$/)
      .first()
      .waitFor({ state: "hidden" })
    assert.equal(await page.getByText(/^Couldn’t load (guest links|link access)/).count(), 0)
  }

  if (id === "03.06") {
    await page.getByRole("button", { name: "Play", exact: true }).waitFor()
  }

  if (id === "10.04" || id === "10.05") {
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll("video")).every(
        (v) => v.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !v.seeking
      )
    )
  }

  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(Array.from(document.images, (image) => image.decode()))
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime))
        .map((a) => a.finished)
    )
  })
}
