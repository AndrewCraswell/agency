import { expect, it, vi } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import type { CompanyInvitation, CompanyProjects, NewCompanyOptions } from "../../../review/model.ts"
import type { ReviewSource } from "../../../review/source.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"

const PAGE = "/companies/new"

const TO_JOIN: NewCompanyOptions = {
  invitation: null,
  companies: [
    { id: "air", name: "Contoso Air", peopleCount: 42 },
    { id: "retail", name: "Contoso Retail", peopleCount: 118 }
  ]
}

const openApp = prepareApp()

/** Someone who is in no company until they set one up. */
function withoutCompany(): Partial<ReviewSource> {
  const companies: CompanyProjects[] = []

  return {
    listProjects: async () => companies,
    async createCompany(name) {
      companies.push({ id: "one", name, canCreate: true, teams: [], projects: [] })

      return { companyId: "one" }
    }
  }
}

it("leads someone without a company from the projects to a new company, and back", async () => {
  const { page } = await openApp("/projects", { source: withoutCompany() })

  await page.getByRole("textbox", { name: "Company or team name" }).fill("Tailwind")
  await page.keyboard.press("Enter")

  await expect.poll(pathOf(page)).toBe("/projects")
  await expect.poll(isShown(page.getByText("Tailwind"))).toBe(true)
})

it("keeps the name when it wasn't saved, and saves it with the next try", async () => {
  const createCompany = vi
    .fn<ReviewSource["createCompany"]>(async () => ({ companyId: "one" }))
    .mockRejectedValueOnce(new Error("Nobody is answering."))

  const { page } = await openApp(PAGE, { source: { createCompany } })
  await page.getByRole("textbox", { name: "Company or team name" }).fill(" Tailwind ")
  await page.getByRole("button", { name: "Continue" }).click()
  await page.getByText("Tailwind wasn’t saved.").waitFor()
  await page.getByRole("button", { name: "Try again" }).click()

  await expect.poll(pathOf(page)).toBe("/projects")
  expect(createCompany.mock.calls).toEqual([["Tailwind"], ["Tailwind"]])
})

it("asks for a name before it saves anything", async () => {
  const createCompany = vi.fn<ReviewSource["createCompany"]>()
  const { page } = await openApp(PAGE, { source: { createCompany } })
  const name = page.getByRole("textbox", { name: "Company or team name" })

  await name.fill("  ")
  await page.keyboard.press("Enter")
  await page.getByText("Enter a name.").waitFor()
  expect(createCompany).not.toHaveBeenCalled()

  await name.fill("T")
  await expect.poll(isShown(page.getByText("Enter a name."))).toBe(false)
})

it("joins the chosen company, and lets someone change their mind with the browser's own button", async () => {
  const joinCompany = vi.fn<ReviewSource["joinCompany"]>(async () => undefined)
  const { page } = await openApp(PAGE, { source: { loadNewCompanyOptions: async () => TO_JOIN, joinCompany } })

  await page.getByRole("button", { name: "Set up another company" }).click()
  await page.getByRole("heading", { name: "Set up your company" }).waitFor()
  await page.goBack()
  await page.getByRole("radio", { name: /Contoso Retail/ }).check()
  await page.getByRole("button", { name: "Join", exact: true }).click()

  await expect.poll(pathOf(page)).toBe("/projects")
  expect(joinCompany.mock.calls).toEqual([["retail"]])
})

it("accepts an invitation only after a yes", async () => {
  const demo = createDemoSource()
  const acceptInvitation = vi.fn<ReviewSource["acceptInvitation"]>(async () => undefined)
  const { page, goTo } = await openApp(`${PAGE}?invitation=contoso`, { source: { ...demo, acceptInvitation } })

  await page.getByRole("button", { name: "Not now" }).click()
  await expect.poll(pathOf(page)).toBe("/projects")
  expect(acceptInvitation).not.toHaveBeenCalled()

  await goTo(`${PAGE}?invitation=contoso`)
  await page.getByRole("button", { name: "Join Contoso" }).click()
  await expect.poll(pathOf(page)).toBe("/projects")
  expect(acceptInvitation.mock.calls).toEqual([["contoso"]])
})

it("names the project that a guest is invited to, because they don't join the company", async () => {
  const guest = { company: "Contoso", project: "Contoso storefront" }
  let invitation: CompanyInvitation = { state: "open", id: "guest", invitedBy: "Mona Kane", role: "viewer", ...guest }

  const { page, goTo } = await openApp(`${PAGE}?invitation=guest`, {
    source: { loadNewCompanyOptions: async () => ({ invitation, companies: [] }) }
  })

  await page.getByRole("heading", { name: "Mona Kane invited you to Contoso storefront" }).waitFor()
  await page.getByRole("button", { name: "Join Contoso storefront" }).waitFor()

  invitation = { state: "forSomeoneElse", ...guest }
  await goTo(`${PAGE}?invitation=guest`)
  await expect
    .poll(isShown(page.getByText("Sign in with the address that was invited to Contoso storefront.")))
    .toBe(true)
})

it("comes back to the invitation after someone signed in with another account", async () => {
  const { page } = await openApp(`${PAGE}?invitation=fabrikam`)

  await page.getByRole("heading", { name: "This invitation isn’t for alex@contoso.com" }).waitFor()
  await page.getByRole("button", { name: "Use another account" }).click()
  await expect.poll(pathOf(page)).toBe("/sign-in")
  await page.getByRole("link", { name: "Sign in with GitHub" }).click()

  await expect.poll(() => page.url()).toContain(`${PAGE}?invitation=fabrikam`)
})
