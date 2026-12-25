import type { Page } from "playwright"
import { expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { prepareApp } from "../../testing/prepareApp.ts"

const openApp = prepareApp()

/** Opens the page for a project that had these numbers of open issues before this week. */
async function openIssues(earlier: readonly number[]) {
  const overview = await createDemoSource().loadAccessibility()
  const openNow = overview.problems.flatMap(({ issues }) => issues).length

  const openByWeek = [...earlier, openNow].map((count, index) => ({
    week: new Date(Date.UTC(2026, 8, 7 + 7 * index)).toISOString(),
    count
  }))

  const { page } = await openApp("/accessibility", {
    source: { loadAccessibility: async () => ({ ...overview, openByWeek }) }
  })

  await page.getByRole("img", { name: /^Open issues by week/ }).waitFor()

  return { page, openNow }
}

const countShown = async (page: Page, count: number) =>
  (await page.locator("body").innerText()).match(new RegExp(String.raw`\b${count} (?:more|open)\b`, "g"))?.length

it.each([
  { name: "the first week", earlier: [] },
  { name: "a week after there were none", earlier: [0] }
])("says how many issues are open only once in $name", async ({ earlier }) => {
  const { page, openNow } = await openIssues(earlier)

  expect(await countShown(page, openNow)).toBe(1)
})
