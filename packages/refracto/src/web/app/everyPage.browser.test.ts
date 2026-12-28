import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { limitAsync } from "es-toolkit"
import type { Page } from "playwright"
import { describe, expect, it } from "vite-plus/test"
import { prepareApp } from "../testing/prepareApp.ts"

const AXE = await readFile(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8")

const PAGES = [
  "/projects",
  "/projects?teams=all",
  "/projects/teams/design-systems",
  "/projects/new",
  "/projects/new?repository=contoso/booking-api",
  "/projects/setup/checkin",
  "/projects/setup/checkin?on=own",
  "/projects/setup/checkin/first-run",
  "/runs",
  "/runs/1042",
  "/runs/900/first-pictures",
  "/runs/900/first-pictures?show=broken",
  "/runs/last-steps",
  "/runs/1042/button--primary",
  "/runs/1042/button--form",
  "/runs/1039/text",
  "/runs/1042?comments=open",
  "/runs/1042/dropdown--open?comments=open&comment=t3",
  "/inbox",
  "/inbox/i1",
  "/inbox/i5",
  "/library",
  "/library?layout=list",
  "/library/button-primary",
  "/accessibility",
  "/accessibility/contrast",
  "/team",
  "/team?tab=people",
  "/team?tab=teams",
  "/team/booking",
  "/settings",
  "/settings?tab=notifications",
  "/settings?tab=accounts",
  "/settings?tab=organization",
  "/settings?tab=reviews",
  "/settings?tab=project",
  "/organizations/new",
  "/organizations/new?invitation=contoso",
  "/organizations/new?invitation=fabrikam",
  "/organizations/new?invitation=old",
  "/sign-in",
  "/sign-in?by=email",
  "/sign-in?confirm=email",
  "/sign-in?problem=interrupted",
  "/sign-in?problem=unavailable",
  "/terminal",
  "/terminal#WDJB-MJHT",
  "/nowhere"
]

const PAGES_AT_ONCE = 5
const openApp = prepareApp()

describe("every page", () => {
  it.each([
    { theme: "light", width: 1440 },
    { theme: "dark", width: 1440 },
    { theme: "light", width: 768 },
    { theme: "light", width: 390 }
  ] as const)("passes axe-core and fits its window in $theme at $width pixels", async ({ theme, width }) => {
    const { page } = await openApp("/runs", { theme, width })
    const origin = new URL(page.url()).origin

    const found = await Promise.all(
      PAGES.map(
        limitAsync(async (url: string) => {
          const tab = await page.context().newPage()
          await tab.goto(origin + url)
          const problems = await findProblems(tab)
          await tab.close()

          return problems.map((problem) => `${url}: ${problem}`)
        }, PAGES_AT_ONCE)
      )
    )

    expect(found.flat()).toEqual([])
  })

  it.each([
    { theme: "light", width: 1440 },
    { theme: "dark", width: 1440 },
    { theme: "light", width: 768 }
  ] as const)("passes axe-core in a pop-up in $theme at $width pixels", async ({ theme, width }) => {
    const { page } = await openApp("/runs/1042/checkbox--checked", { theme, width })
    await page.getByRole("img", { name: /, after$/ }).waitFor()
    await page.keyboard.press("c")
    await page.getByRole("button", { name: "Comment on the picture (C)", pressed: true }).waitFor()
    await page.keyboard.press("Enter")
    // Once the pop-up has the focus, Fluent hides the page behind it from screen readers.
    await page.locator("#root[aria-hidden=true]").waitFor({ state: "attached" })

    expect(await runAxe(page, "[role=dialog]")).toEqual([])
  })
})

async function findProblems(page: Page): Promise<string[]> {
  await page.getByRole("heading", { level: 1 }).waitFor()
  // A run that is going keeps its spinner in the list, on its badge, and next to its step.
  await expect
    .poll(
      () => page.locator(".fui-Skeleton, .fui-Spinner:not([data-part=steps] *, .fui-Badge *, [role=row] *)").count(),
      {
        timeout: 10_000
      }
    )
    .toBe(0)
  await page.waitForLoadState("networkidle")

  return runAxe(page, "html")
}

async function runAxe(page: Page, checked: string): Promise<string[]> {
  await page.evaluate(AXE)

  return page.evaluate(async (selector) => {
    const { axe } = globalThis
    const transitions = document.getAnimations().filter((animation) => animation instanceof CSSTransition)
    // A button that just became available still has its old color for a moment.
    await Promise.allSettled(transitions.map(({ finished }) => finished))
    // Fluent's focus management adds these hidden stops. They pass focus on, so nobody lands on one.
    const { violations } = await axe.run({ include: [[selector]], exclude: [["[data-tabster-dummy]"]] })
    const isTooWide = document.documentElement.scrollWidth > innerWidth

    return [...violations.map(({ id, nodes }) => `${id} ${nodes[0]?.html}`), ...(isTooWide ? ["too wide"] : [])]
  }, checked)
}
