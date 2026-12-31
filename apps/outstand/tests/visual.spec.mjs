import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"
import catalog from "../src/catalog.json" with { type: "json" }
import { checkAccessibility } from "./accessibility.mjs"
import { capture, openView, requireSandbox } from "./view.mjs"

const sample = JSON.parse(readFileSync(new URL("./visual/sample.json", import.meta.url), "utf8"))
let page

test.beforeAll(async ({ browser, baseURL }) => {
  await requireSandbox()
  expect(sample.organization.demo).toBe(true)
  page = await browser.newPage({
    baseURL,
    locale: "en-US",
    timezoneId: "America/Los_Angeles",
    reducedMotion: "reduce",
    colorScheme: "light",
    deviceScaleFactor: 1,
    serviceWorkers: "block"
  })
  await page.clock.setFixedTime(new Date(sample.captured))
  // A route handler disables Chromium's asset cache for hundreds of modules on every navigation.
  await page.addInitScript(
    ({ organization, reviews, reports, invitation }) => {
      if (window !== window.top) {
        return
      }

      localStorage.clear()
      sessionStorage.clear()

      // The invitation preview requires a real sample cookie and corresponding D1 workspace.
      if (location.pathname === invitation) {
        return
      }

      const send = window.fetch.bind(window)
      window.fetch = async (input, options) => {
        const url = new URL(input instanceof Request ? input.url : input, location.href)

        if (url.origin === location.origin && options?.method === "POST" && options.body) {
          if (url.pathname === "/api/advertising") {
            const workspace = organization.document.workspaces.find(
              (w) => w.id === JSON.parse(options.body).workspaceId
            )

            return Response.json({
              revision: 1,
              campaigns: [],
              accounts: [
                { id: "demo", name: workspace.name + " Ads", platform: "Instagram", paused: false, limit: 100000 }
              ]
            })
          }

          if (url.pathname === "/api/guest-links" && JSON.parse(options.body).action === "list") {
            return Response.json(reviews)
          }

          if (url.pathname === "/api/report-links" && JSON.parse(options.body).action === "status") {
            return Response.json(reports)
          }
        }

        if (
          url.origin === location.origin &&
          url.pathname === "/api/organization" &&
          (options?.method ?? "GET") === "GET"
        ) {
          return Response.json(organization)
        }

        return send(input, options)
      }
    },
    { ...sample, invitation: "/" + catalog["11.07"].path }
  )
})

test.afterAll(async () => page?.close())

function checkView(id, name, viewport) {
  test(name + " " + catalog[id].title, async () => {
    const errors = []
    const logError = (error) => errors.push(error.message)
    page.on("pageerror", logError)

    try {
      await page.context().clearCookies()
      await openView(page, id, viewport)
      await expect(page).toHaveScreenshot(name + ".png")

      await capture(page, name)
      await checkAccessibility(page)

      expect(errors).toEqual([])
    } finally {
      page.off("pageerror", logError)
    }
  })
}

for (const id of Object.keys(catalog)) {
  checkView(id, id)
}

// The original account connection flow uses shorter frames than the desktop redesign.
for (const id of ["11.01", "11.02", "11.03", "11.04", "11.05", "11.07", "11.08", "11.09", "11.10", "11.11"]) {
  checkView(id, id + "-original", { width: 1440, height: 900 })
}
