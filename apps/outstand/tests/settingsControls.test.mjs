import assert from "node:assert/strict"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import { afterPause } from "../src/settings/billingPreview.ts"
import { capture, openView, requireSandbox, sandbox } from "./view.mjs"

await requireSandbox()

const button = (scope, name) => scope.getByRole("button", { name, exact: true })
const laptop = { width: 1024, height: 768 }

async function desktop(t) {
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const page = await browser.newPage({ baseURL: sandbox, viewport: laptop, reducedMotion: "reduce" })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  t.after(() => assert.deepEqual(errors, []))

  return page
}

await test("email can be turned off without losing saved delivery choices", async (t) => {
  const page = await desktop(t)
  await openView(page, "13.02", laptop)
  const frequency = page.getByLabel("Email frequency")
  const alert = page.getByRole("checkbox", { name: "Publishing results via Email" })
  await frequency.selectOption("Daily digest")
  await alert.check()
  await frequency.selectOption("Off")
  await expect(alert).toBeDisabled()
  const preview = button(page, "Preview digest")
  await expect(preview).toBeDisabled()
  await button(page, "Save changes").press("Enter")
  await page.getByText("Changes saved", { exact: true }).first().waitFor()
  await page.reload()
  await expect(frequency).toHaveValue("Off")
  await frequency.selectOption("Weekly digest")
  await expect(alert).toBeChecked()
  await preview.press("Enter")
  await expect(page.getByRole("dialog", { name: /Weekly digest/ })).toBeVisible()
  await capture(page, "13.02-digest")
  await page.keyboard.press("Escape")
  await expect(preview).toBeFocused()
})

await test("integration search offers a recovery path and previews workspace alerts without delivery", async (t) => {
  const page = await desktop(t)
  await openView(page, "13.10", laptop)
  const search = page.getByRole("searchbox", { name: "Find an integration" })
  await search.fill("nothing matches")
  await expect(page.getByText(/No matching integrations/)).toBeVisible()
  await search.press("Escape")
  await expect(search).toHaveValue("")
  await search.fill("Slack")
  const preview = button(page, "View alerts for Slack")
  await preview.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Slack" })
  await expect(dialog).toBeVisible()
  await capture(page, "13.10-alerts")
  await page.keyboard.press("Escape")
  await expect(preview).toBeFocused()
  await preview.press("Enter")
  await button(dialog, "Edit notifications").click()
  await expect(page.getByLabel("Email frequency")).toBeVisible()
})

await test("a sample plan can pause across a month boundary and undo the saved preview", async (t) => {
  assert.equal(afterPause("2028-01-31", 1), "2028-02-29")
  assert.equal(afterPause("2026-12-31", 2), "2027-02-28")
  const page = await desktop(t)
  await openView(page, "14.04", laptop)
  const dialog = page.getByRole("dialog").filter({ has: page.getByLabel("Pause duration") })
  await dialog.getByLabel("Pause duration").selectOption("Pause for two months")
  await button(dialog, "Review pause dates").press("Enter")
  await expect(dialog.getByText(/Pause on .* and resume on/)).toBeVisible()
  await capture(page, "14.04-pause")
  await button(dialog, "Confirm pause").click()
  await expect(dialog).toHaveCount(0)
  const summary = page.getByText(/Sample plan pauses on/)
  await expect(summary).toBeVisible()
  await page.reload()
  await expect(summary).toBeVisible()
  await button(page, "Undo").click()
  await page.getByText("Preview cleared", { exact: true }).first().waitFor()
  await page.reload()
  await expect(button(page, "Update details")).toBeVisible()
  await expect(summary).toHaveCount(0)
})

await test("sandbox billing edits persist and a sample cancellation is reversible", async (t) => {
  const page = await desktop(t)
  await openView(page, "14.01", laptop)
  await button(page, "Update details").press("Enter")
  const dialog = page.getByRole("dialog", { name: "Billing details" })
  await dialog.getByLabel("Billing email").fill("invalid")
  await expect(button(dialog, "Save details")).toBeDisabled()
  await dialog.getByLabel("Billing email").fill("billing@example.test")
  await capture(page, "14.01-details")
  await button(dialog, "Save details").click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(page.getByText("billing@example.test")).toBeVisible()
  await button(page, "Cancel subscription").click()
  const pause = page.getByRole("dialog", { name: "Taking a break?" })
  await pause.getByLabel("Reason").selectOption("Cost")
  await button(pause, "Continue to cancellation").click()
  await button(
    page.getByRole("dialog").filter({ has: button(page, "Cancel subscription") }),
    "Cancel subscription"
  ).click()
  await button(page, "Resume plan").click()
  await expect(button(page, "Update details")).toBeVisible()
  await page.reload()
  await expect(page.getByText("billing@example.test")).toBeVisible()
  await expect(button(page, "Review cancellation")).toHaveCount(0)
})

await test("feedback saved from the dialog is available after reopening the sample", async (t) => {
  const page = await desktop(t)
  await openView(page, "13.03", laptop)
  const dialog = page.getByRole("dialog").filter({ has: page.getByRole("textbox", { name: "Feedback", exact: true }) })
  const submit = button(dialog, "Save feedback")
  const field = dialog.getByRole("textbox", { name: "Feedback", exact: true })
  await field.fill("   ")
  await expect(submit).toBeDisabled()
  await field.fill("Show my preferred time zone on the weekly digest.")
  await submit.press("Enter")
  await expect(dialog).toHaveCount(0)
  await openView(page, "13.03", laptop)
  await expect(field).toHaveValue("Show my preferred time zone on the weekly digest.")
})

await test("a sample profile photo survives reload and can be removed", async (t) => {
  const page = await desktop(t)
  await openView(page, "13.01", laptop)
  const picker = button(page, "Change photo")
  await picker.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Choose a profile photo" })
  await capture(page, "13.01-photo")
  await dialog
    .getByRole("button")
    .filter({ has: page.locator("img") })
    .first()
    .press("Enter")
  await expect(picker).toBeFocused()

  async function save() {
    const saved = page.waitForResponse(
      (r) => r.url().includes("/api/organizations/sample") && r.request().method() !== "GET" && r.ok()
    )

    await button(page, "Save changes").click()
    await saved
    await page.reload()
    await expect(picker).toBeVisible()
  }

  await save()
  const image = button(page, "Account").locator("img")
  await expect(image).toBeVisible()
  await picker.click()
  await button(dialog, "Use initials").click()
  await save()
  await expect(image).toHaveCount(0)
})
