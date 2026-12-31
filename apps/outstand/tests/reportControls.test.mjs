import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import { addSampleReport } from "../src/adapters/server/sampleReport.server.ts"
import { clientCopy, clientCopySchema } from "../src/domain/clientCopy.ts"
import { emptyOrganization } from "../src/domain/model.ts"
import { newWorkspace } from "../src/domain/posts.ts"
import { reportSetting, validLayout } from "../src/domain/reportSettings.ts"
import { capture, openView, requireSandbox, sandbox } from "./view.mjs"

await test("report targets accept positive whole numbers or a blank field", () => {
  const valid = (target) =>
    validLayout({
      layout: "Editorial",
      goal: "Clicks",
      target,
      sections: ["Clicks"],
      boost: false,
      deliveryNotes: false
    })

  for (const target of ["", "1", "7250"]) {
    assert.equal(valid(target), true, target)
  }

  for (const target of ["0", "0xA", "1e3", "NaN", "4.2", "-20", "9007199254740992"]) {
    assert.equal(valid(target), false, target)
  }
})

await test("an editorial copy carries the target and selected comparison only for visible measures", () => {
  const data = emptyOrganization("Agency")
  data.workspaces.push(newWorkspace("Coffee"))
  addSampleReport(data)
  const [report] = data.reports

  const preference = (key, value) => {
    data.preferences[reportSetting(report.id, key)] = value
  }

  const metrics = () => clientCopySchema.parse(clientCopy(data, report)).metrics
  const clicks = () => metrics().find((m) => m.label === "Link clicks")

  preference("layout", "Editorial")
  preference("goal", "Clicks")
  preference("target", "7409")
  report.snapshot.priorPeriod = "March 2026"
  assert.match(clicks().detail, /^Target of 7,409\. .+ vs\. March 2026$/)
  preference("compare", "off")
  assert.equal(clicks().detail, "Target of 7,409")
  preference("layout", "Visual")
  assert.equal(clicks().detail, undefined)
  preference("layout", "Editorial")
  report.sections = ["Reach"]
  assert.equal(clicks(), undefined)
  assert.equal(metrics()[0].detail, undefined)
})

async function desktop(t) {
  await requireSandbox()
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const page = await browser.newPage({ baseURL: sandbox, reducedMotion: "reduce" })
  const button = (name) => page.getByRole("button", { name, exact: true })
  const load = (id) => openView(page, id, { width: 1024, height: 768 })

  return { page, button, load }
}

await test("report search preserves the period and schedules restores focus to its trigger", async (t) => {
  const { page, button, load } = await desktop(t)
  await load("09.07")
  const search = page.getByRole("searchbox", { name: "Search reports" })
  const period = page.getByRole("combobox", { name: "Reporting period" })
  await period.selectOption({ index: 1 })
  const selected = await period.inputValue()
  await search.fill("unmatched workspace name")
  await expect(button("Clear filters")).toBeVisible()
  await search.press("Escape")
  await expect(search).toHaveValue("")
  await expect(period).toHaveValue(selected)
  await expect(page.getByRole("table", { name: "Client reports" })).toBeVisible()
  await capture(page, "09.07-period")
  const trigger = button("Delivery schedules")
  await trigger.press("Enter")
  const draft = page.getByRole("combobox", { name: "Report draft" })
  await expect(draft).toBeVisible()
  await capture(page, "09.07-choose-draft")
  await draft.press("Escape")
  await expect(trigger).toBeFocused()
})

await test("advanced options explain an invalid target and return focus when closed", async (t) => {
  const { page, button, load } = await desktop(t)
  await load("09.08")
  const options = button("Layout, goals and measures")
  await options.press("Enter")
  const target = page.getByRole("textbox", { name: "Target" })
  await target.fill("1e3")
  await expect(target).toHaveAttribute("aria-invalid", "true")
  await expect(button("Create draft")).toBeDisabled()
  await target.fill("1,500")
  await expect(button("Create draft")).toBeEnabled()
  await target.press("Tab")
  await expect(target).toHaveValue("1,500")
  await expect(page.getByRole("button", { name: "Back", exact: true })).toBeInViewport({ ratio: 1 })
  await capture(page, "09.08-goals")
  await page.getByRole("dialog").getByRole("button", { name: "Back", exact: true }).press("Enter")
  await expect(options).toBeFocused()
})

await test("accepting and undoing a summary preserves author commentary and focus", async (t) => {
  const { page, button, load } = await desktop(t)
  await load("09.09")
  const text = page.getByRole("textbox", { name: "Commentary" })
  await text.fill("Keep my original summary.")
  await button("Suggest a draft").press("Enter")
  await button("Use this summary").press("Enter")
  await expect(text).toBeFocused()
  await expect(text).not.toHaveValue("Keep my original summary.")
  await capture(page, "09.09-undo")
  await button("Undo summary change").press("Enter")
  await expect(text).toHaveValue("Keep my original summary.")
  await expect(text).toBeFocused()
})

await test("analytics exports a filtered PDF download", async (t) => {
  const { page, button, load } = await desktop(t)
  await load("09.06")
  await page.getByRole("radio", { name: /PDF report/ }).click()
  await page.getByRole("combobox", { name: "Export channel" }).selectOption("Instagram")
  await capture(page, "09.06-pdf")
  const [file] = await Promise.all([page.waitForEvent("download"), button("Export").press("Enter")])
  assert.match(file.suggestedFilename(), /\.pdf$/)
  const content = await readFile(await file.path())
  assert.equal(content.toString("ascii", 0, 5), "%PDF-")
})
