import assert from "node:assert/strict"
import { test } from "node:test"
import { chromium, expect } from "@playwright/test"
import { openView, requireSandbox, sandbox } from "./view.mjs"

async function motionPage(t, reducedMotion) {
  await requireSandbox()
  const browser = await chromium.launch({ executablePath: process.env.OUTSTAND_BROWSER })
  t.after(() => browser.close())
  const page = await browser.newPage({ baseURL: sandbox, reducedMotion })

  // Screenshot checks intentionally suppress motion. Listen before navigation so even
  // the first frame of an already-open route is covered, independent of machine speed.
  await page.addInitScript(() => {
    window.surfaceMotion = []

    function record(event) {
      const element = event.target
      const slot = element.dataset.slot

      if (!slot || (!element.hasAttribute("data-open") && !element.hasAttribute("data-closed"))) {
        return
      }

      const style = getComputedStyle(element)
      const duration = event.type === "animationstart" ? style.animationDuration : style.transitionDuration

      if (parseFloat(duration) > 0) {
        window.surfaceMotion.push({
          slot,
          open: element.hasAttribute("data-open"),
          effect: event.propertyName ?? event.animationName
        })
      }
    }

    document.addEventListener("animationstart", record, true)
    document.addEventListener("transitionrun", record, true)
  })

  return page
}

async function observed(page, slot, open) {
  return page.evaluate(
    ({ slot, open }) =>
      window.surfaceMotion.filter((entry) => entry.slot === slot && entry.open === open).map((entry) => entry.effect),
    { slot, open }
  )
}

async function exercise(page, trigger, slot, effect) {
  await page.evaluate(() => {
    window.surfaceMotion = []
  })
  await trigger.press("Enter")
  const content = page.locator('[data-slot="' + slot + '"]:visible')
  await expect(content).toHaveCount(1)
  await expect.poll(() => observed(page, slot, true)).toContain(effect)
  await content.evaluate((element) => Promise.allSettled(element.getAnimations().map((a) => a.finished)))
  await page.keyboard.press("Escape")
  await expect(content).toHaveCount(0)
  assert.ok((await observed(page, slot, false)).length > 0, slot + " should animate before unmount")
  await expect(trigger).toBeFocused()
}

await test("routed, local and anchored surfaces enter, exit and restore keyboard focus", async (t) => {
  const page = await motionPage(t, "no-preference")
  await openView(page, "01.01")
  const button = (name) => page.getByRole("button", { name, exact: true })
  await exercise(page, button("Suggest drafts"), "sheet-content", "translate")
  await exercise(page, button("Edit targets"), "dialog-content", "dialog-arrive")
  await exercise(page, button("New post"), "dialog-content", "dialog-arrive")
  await exercise(page, button("Search or jump to…"), "dialog-content", "dialog-arrive")
  await exercise(page, button("Choose a workspace"), "popover-content", "enter")
  await exercise(page, button("Account"), "dropdown-menu-content", "enter")

  await openView(page, "10.04")

  const asset = page
    .getByRole("article")
    .first()
    .getByRole("button", { name: /^View / })
    .first()

  await exercise(page, asset, "dialog-content", "dialog-arrive")
  await page.setViewportSize({ width: 390, height: 844 })
  await exercise(page, button("Toggle Sidebar"), "sidebar", "translate")
})

await test("an initially open sheet and inline planner filters animate in both directions", async (t) => {
  const page = await motionPage(t, "no-preference")
  await openView(page, "01.09")
  await expect.poll(() => observed(page, "sheet-content", true)).toContain("translate")
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toHaveCount(0)
  assert.ok((await observed(page, "sheet-content", false)).includes("translate"))

  await openView(page, "02.01")
  const filters = page.getByRole("button", { name: "Filters", exact: true })

  for (const open of [true, false]) {
    await filters.press("Enter")
    await expect(filters).toHaveAttribute("aria-expanded", String(open))
    await expect.poll(() => observed(page, "collapsible-content", open)).toContain("height")
    await filters.evaluate(() =>
      Promise.allSettled(
        document
          .getAnimations()
          .filter((a) => a.effect?.target?.dataset?.slot === "collapsible-content")
          .map((a) => a.finished)
      )
    )
    await expect(filters).toBeFocused()
  }
})

await test("composer link controls preserve focus through dismissal and immediate reopening", async (t) => {
  const page = await motionPage(t, "no-preference")
  await openView(page, "03.03")
  const field = page.getByRole("textbox", { name: "Link URL" })
  const toolbar = page.getByRole("button", { name: "Insert link", exact: true })
  const button = page.getByRole("button", { name: "Add link", exact: true })
  await toolbar.press("Enter")
  await expect(field).toBeFocused()
  await field.fill("https://example.com/")
  await field.press("Escape")
  await expect(toolbar).toBeFocused()
  await expect(toolbar).toHaveAttribute("aria-expanded", "false")
  await button.press("Enter")
  await expect(field).toBeFocused()
  await expect(field).toHaveValue("https://example.com/")
  await field.press("Escape")
  await expect(button).toBeFocused()
  await expect(field).toHaveCount(0)
})

await test("the navigation stays usable while a new workspace view loads", async (t) => {
  const page = await motionPage(t, "no-preference")
  const pending = Promise.withResolvers()

  await openView(page, "01.01")
  await page.route("**/src/reports/Reports.tsx*", async (route) => {
    await pending.promise
    await route.continue()
  })
  const reports = page.getByRole("button", { name: "Reports", exact: true })
  const navigation = page.getByRole("button", { name: "Toggle Sidebar" })

  try {
    await reports.press("Enter")
    await expect(page.locator('[data-slot="content-placeholder"]')).toBeVisible()
    await expect(navigation).toBeVisible()
    await expect(page.getByRole("button", { name: "Today", exact: true })).toBeEnabled()
  } finally {
    pending.resolve()
  }

  await expect(page.getByRole("button", { name: "New report", exact: true })).toBeVisible({ timeout: 15000 })
  await expect(page.locator('[data-slot="content-placeholder"]')).toHaveCount(0)
})

await test("reduced motion skips the effects without leaving a portal or losing the trigger", async (t) => {
  const page = await motionPage(t, "reduce")
  await openView(page, "01.01")

  for (const label of ["Suggest drafts", "Edit targets", "New post"]) {
    const trigger = page.getByRole("button", { name: label, exact: true })
    await trigger.press("Enter")
    await expect(page.getByRole("dialog")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.locator('[data-slot="sheet-content"],[data-slot="dialog-content"]')).toHaveCount(0)
    await expect(trigger).toBeFocused()
  }

  assert.deepEqual(await page.evaluate(() => window.surfaceMotion), [])
})
