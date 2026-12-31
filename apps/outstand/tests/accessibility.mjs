import { expect } from "@playwright/test"

// Read the computed tree, including names provided through labels and references.
// A text-only confirmation has a heading instead of an artificial tab stop.
export async function checkAccessibility(page) {
  const tree = await page.locator("body").ariaSnapshot()

  const unnamed = tree
    .split("\n")
    .filter((line) =>
      /^\s*- (?:button|checkbox|combobox|dialog|alertdialog|link|menuitem|radio|searchbox|slider|spinbutton|switch|tab|textbox)(?:$|:| \[)/.test(
        line
      )
    )

  expect(unnamed, "Interactive controls and dialogs need accessible names").toEqual([])
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    "Page overflows the viewport"
  ).toBeLessThanOrEqual(0)

  const dialog = page.getByRole("dialog").or(page.getByRole("alertdialog"))
  const active = (await dialog.count()) ? dialog.last() : page.locator("body")

  const controls = active
    .locator(
      'button:enabled, input:enabled:not([type="hidden"]), select:enabled, textarea:enabled, a[href], summary, [tabindex="0"]'
    )
    .filter({ visible: true })

  if (!(await controls.count())) {
    await expect(active.getByRole("heading", { level: 1 })).toBeFocused()

    return
  }

  await page.keyboard.press("Tab")
  await expect
    .poll(
      () =>
        active.evaluate(
          (root) =>
            document.activeElement !== document.body &&
            root.contains(document.activeElement) &&
            !document.activeElement.closest('[inert],[aria-hidden="true"]')
        ),
      { message: "Tab must reach visible content in the active surface" }
    )
    .toBe(true)
}
