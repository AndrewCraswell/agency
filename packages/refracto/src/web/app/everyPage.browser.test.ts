import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import type { Page } from "playwright"
import { describe, expect, it } from "vitest"
import { prepareApp } from "../testing/prepareApp.ts"

const AXE = await readFile(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8")
const PAGES = [
  "/runs",
  "/runs/1042",
  "/runs/1042/button--primary",
  "/runs/1042/button--form",
  "/runs/1039/text",
  "/library",
  "/library?layout=list",
  "/library/button-primary",
  "/accessibility",
  "/accessibility/contrast",
  "/team",
  "/settings",
  "/settings?tab=project",
  "/sign-in",
  "/nowhere"
]
const openApp = prepareApp()

describe("every page", () => {
  it.each([
    { theme: "light", width: 1440 },
    { theme: "dark", width: 1440 },
    { theme: "light", width: 390 }
  ] as const)("passes axe-core and fits its window in $theme at $width pixels", async ({ theme, width }) => {
    const { page } = await openApp("/runs", { theme, width })
    const origin = new URL(page.url()).origin
    const found = await Promise.all(
      PAGES.map(async (url) => {
        const tab = await page.context().newPage()
        await tab.goto(origin + url)
        const problems = await findProblems(tab)
        await tab.close()

        return problems.map((problem) => `${url}: ${problem}`)
      })
    )

    expect(found.flat()).toEqual([])
  })
})

async function findProblems(page: Page): Promise<string[]> {
  await page.getByRole("heading").first().waitFor()
  await page.waitForLoadState("networkidle")
  await page.evaluate(AXE)

  return page.evaluate(async () => {
    const { axe } = globalThis as unknown as { axe: typeof import("axe-core") }
    // Fluent's focus management adds these hidden stops. They pass focus on, so nobody lands on one.
    const { violations } = await axe.run({ exclude: [["[data-tabster-dummy]"]] })
    const isTooWide = document.documentElement.scrollWidth > innerWidth

    return [...violations.map(({ id, nodes }) => `${id} ${nodes[0]?.html}`), ...(isTooWide ? ["too wide"] : [])]
  })
}
