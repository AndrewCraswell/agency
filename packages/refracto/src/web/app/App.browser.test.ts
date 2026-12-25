import { describe, expect, it } from "vite-plus/test"
import { notImplemented } from "../../review/notImplemented.ts"
import { isShown, pathOf, prepareApp } from "../testing/prepareApp.ts"

const openApp = prepareApp()

describe("finding the way", () => {
  it("opens the best match when someone types and presses Enter right away", async () => {
    const { page } = await openApp("/library")
    await page.getByRole("heading", { name: "Library" }).waitFor()

    await page.keyboard.press("Control+k")
    await page.keyboard.type("tabs vert")
    await page.getByRole("option", { name: "Tabs vertical" }).waitFor()
    await page.keyboard.press("Enter")

    await expect.poll(pathOf(page)).toBe("/runs/1042/tabs--vertical")
  })

  it("loads a page again after its request failed", async () => {
    let isDown = true

    const { page } = await openApp("/runs", {
      source: {
        listRuns: async () => {
          if (isDown) {
            throw new Error("Refracto isn’t answering.")
          }

          return []
        }
      }
    })

    const retry = page.getByRole("button", { name: "Try again" })
    await retry.waitFor()

    isDown = false
    await retry.click()

    await expect.poll(isShown(page.getByRole("button", { name: "Start a run" }))).toBe(true)
    expect(await retry.count()).toBe(0)
  })

  it("keeps the app’s navigation on an address that doesn’t exist", async () => {
    const { page } = await openApp("/nowhere")
    await expect.poll(isShown(page.getByRole("heading", { name: "This page doesn’t exist" }))).toBe(true)

    await page.getByRole("navigation", { name: "Main" }).getByText("Library").click()

    await expect.poll(pathOf(page)).toBe("/library")
  })
})

describe("what isn’t built yet", () => {
  it("says so when someone tries it, and stays where it was", async () => {
    const { page } = await openApp("/runs", { source: { startRun: async () => notImplemented("startRun") } })
    await page.getByText("All runs").waitFor()

    await page.getByRole("button", { name: "Start a run" }).click()
    await page.getByRole("button", { name: "Start run" }).click()

    await expect.poll(isShown(page.getByText("Starting a run from here isn’t available yet"))).toBe(true)
    await expect.poll(pathOf(page)).toBe("/runs")
  })

  it("shows no made-up people on the team page", async () => {
    const { page } = await openApp("/team", { source: { listTeam: async () => notImplemented("team") } })

    await expect.poll(isShown(page.getByText("The team page isn’t available yet"))).toBe(true)
  })
})
