import { expect, it } from "vite-plus/test"
import { pathOf, prepareApp } from "../../testing/prepareApp.ts"

const openApp = prepareApp()

it("finds a project by its folder, and keeps the search in the address", async () => {
  const { page } = await openApp("/projects")

  const names = () =>
    page.getByRole("group").evaluateAll((cards) => cards.map((card) => card.getAttribute("aria-label")))

  await expect.poll(names).toHaveLength(6)

  await page.getByRole("searchbox", { name: "Find a project" }).fill("apps/")
  await expect.poll(names).toEqual(["Contoso Air booking", "Contoso admin"])

  await page.reload()
  await expect.poll(names).toEqual(["Contoso Air booking", "Contoso admin"])

  await page.getByRole("searchbox", { name: "Find a project" }).fill("bokking")
  await page.getByRole("button", { name: "Clear search" }).click()
  await expect.poll(names).toHaveLength(6)
})

it("opens the runs of a project with the keyboard", async () => {
  const { page } = await openApp("/projects")

  await page.getByRole("button", { name: "Contoso design system" }).press("Enter")

  await expect.poll(pathOf(page)).toBe("/runs")
})
