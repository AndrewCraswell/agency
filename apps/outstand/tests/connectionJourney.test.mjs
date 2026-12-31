import assert from "node:assert/strict"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import { capture, openView, requireSandbox, sandbox } from "./view.mjs"

await requireSandbox()

const laptop = { width: 1024, height: 768 }
const narrow = { width: 390, height: 844 }
const button = (area, name) => area.getByRole("button", { name, exact: true })

async function start(t) {
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const page = await browser.newPage({ baseURL: sandbox, viewport: laptop, reducedMotion: "reduce" })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  t.after(() => assert.deepEqual(errors, []))

  return page
}

await test("setup keeps the invitation draft across steps and offers undo from the keyboard", async (t) => {
  const page = await start(t)
  const steps = page.getByRole("navigation", { name: "Setup steps" })
  const note = page.getByLabel("Message")
  await openView(page, "12.03", laptop)
  await note.fill("Please connect both profiles by Friday.")
  await button(page, "Remove Facebook").press("Enter")
  await expect(button(page, "Undo")).toBeFocused()
  await button(page, "Undo").press("Enter")
  await expect(button(page, "Remove Facebook")).toBeVisible()
  await button(page, "Add platform").press("Enter")
  await page.getByRole("menuitem", { name: "Google Business" }).press("Enter")
  await expect(page.getByRole("checkbox", { name: "Google Business" })).toBeChecked()
  await steps.getByRole("button", { name: /First drafts/ }).press("Enter")
  await expect(page.getByRole("region", { name: "First drafts" })).toBeFocused()
  await button(page, "Back").press("Enter")
  await expect(note).toHaveValue("Please connect both profiles by Friday.")
  await expect(button(page, "Remove Google Business")).toBeVisible()
  const preview = button(page, "Preview portal")
  await expect(preview).toBeEnabled()
  await preview.press("Enter")
  await page.locator('[data-page="11.08"]').waitFor()
  await expect(page.getByText("Please connect both profiles by Friday.")).toBeVisible()
  await expect(button(page, "Connect Google Business")).toBeVisible()
})

await test("small screens keep the setup controls reachable without horizontal scrolling", async (t) => {
  const page = await start(t)

  for (const size of [laptop, narrow]) {
    for (const id of ["12.03", "12.04"]) {
      await openView(page, id, size)
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        id + " overflows at " + size.width
      )
      await capture(page, id + (size === laptop ? "-compact" : "-narrow"))
    }
  }
})

await test("the platform search can be reset without closing or losing a selection", async (t) => {
  const page = await start(t)
  await openView(page, "11.02", laptop)
  const dialog = page.getByRole("dialog")
  const search = dialog.getByRole("searchbox", { name: "Search platforms" })
  await search.fill("No such platform")
  await expect(dialog.getByText("No platforms match your search.")).toBeVisible()
  await search.press("Escape")
  await expect(search).toHaveValue("")
  await expect(search).toBeFocused()
  await dialog.getByRole("radio", { name: /I’ll sign in now/ }).click()
  await dialog.getByRole("checkbox", { name: "Google Business" }).press("Space")
  await dialog.getByRole("radio", { name: /Ask the client/ }).click()
  await expect(dialog.getByRole("checkbox", { name: "Google Business" })).toBeChecked()
  await button(dialog, "Continue").press("Enter")
  await expect(button(dialog, "Remove Google Business")).toBeVisible()
})

await test("a failed preview can be retried without losing progress or repeating a confirmed grant", async (t) => {
  const page = await start(t)
  const attempts = []
  const connected = new Set()
  const expiresAt = new Date(Date.now() + 3600000).toISOString()
  await page.route("**/api/connect", (route) =>
    route.fulfill({
      json: {
        simulation: true,
        workspaceName: "Bookshop",
        organizationName: "Studio",
        expiresAt,
        steps: ["instagram", "googlebusiness"].map((platform) => ({
          platform,
          connected: connected.has(platform),
          url: "https://simulation.invalid/connect/" + platform
        }))
      }
    })
  )
  await page.route("**/api/local/authorizations", (route) => {
    const { step } = route.request().postDataJSON()
    attempts.push(step)

    if (attempts.length === 1) {
      return route.fulfill({ status: 503 })
    }

    connected.add(step)

    if (step === "googlebusiness") {
      return route.abort()
    }

    return route.fulfill({ json: {} })
  })
  await page.goto("/connect#local-preview")

  const submit = async (name) => {
    await button(page, "Connect " + name).press("Enter")
    await button(page.getByRole("dialog"), "Preview connection").press("Enter")
  }

  await submit("Instagram")
  await expect(page.getByText("Couldn’t confirm the connection. Try again.")).toBeVisible()
  await expect(page.getByText("0 of 2 connected")).toBeVisible()
  await submit("Instagram")
  await expect(page.getByText("1 of 2 connected")).toBeVisible()
  await button(page, "Done for now").press("Enter")
  await button(page, "Resume").press("Enter")
  await expect(button(page, "Connect Google Business")).toBeFocused()
  await submit("Google Business")
  await expect(page.getByRole("heading", { name: "Bookshop’s accounts are connected" })).toBeVisible()
  await expect(page.getByText("2 of 2 connected")).toBeVisible()
  await expect(page.getByRole("alert")).toHaveCount(0)
  assert.deepEqual(attempts, ["instagram", "instagram", "googlebusiness"])
})

await test("a stalled checklist refresh cannot keep an expired invitation visible", async (t) => {
  const page = await start(t)
  await page.clock.install()
  const expiresAt = new Date(Date.now() + 60000).toISOString()
  let stall = false
  await page.route("**/api/connect", (route) => {
    if (stall) {
      return
    }

    return route.fulfill({
      json: {
        simulation: true,
        workspaceName: "Bookshop",
        organizationName: "Studio",
        expiresAt,
        steps: [{ platform: "instagram", connected: false, url: "https://simulation.invalid/connect/instagram" }]
      }
    })
  })
  await page.route("**/api/local/authorizations", (route) => {
    stall = true

    return route.fulfill({ json: {} })
  })
  await page.goto("/connect#short-preview")
  await button(page, "Connect Instagram").press("Enter")
  const refresh = page.waitForRequest("**/api/connect")
  await button(page.getByRole("dialog"), "Preview connection").press("Enter")
  await refresh
  await page.clock.fastForward(70000)
  await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible()
  await expect(page.getByText(/Bookshop/)).toHaveCount(0)
})
