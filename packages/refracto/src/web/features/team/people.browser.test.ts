import { describe, expect, it, vi } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { notImplemented } from "../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../review/source.ts"
import { isShown, prepareApp } from "../../testing/prepareApp.ts"

const openApp = prepareApp()
const PEOPLE = "/team?tab=people"

const findIn = async (source: ReviewSource, email: string) =>
  (await source.listCompanyPeople()).people.find((person) => person.email === email)

describe("the people in a company", () => {
  it("can be found by name, by address, and by team", async () => {
    const { page } = await openApp(PEOPLE)
    const rowOf = (name: string) => page.getByRole("row", { name })
    await rowOf("Kat Larsson").waitFor()

    await page.getByRole("searchbox", { name: "Find a person" }).fill("sam@")
    await expect.poll(isShown(rowOf("Kat Larsson"))).toBe(false)
    expect(await rowOf("sam@fabrikam.com").isVisible()).toBe(true)

    await page.getByRole("searchbox", { name: "Find a person" }).fill("")
    await page.getByRole("combobox", { name: "Team" }).click()
    await page.getByRole("option", { name: "Loyalty" }).click()
    await expect.poll(() => page.getByRole("row").count()).toBe(3)
    expect(await rowOf("Kat Larsson").isVisible()).toBe(true)
  })

  it("come in parts when there are many", async () => {
    const demo = createDemoSource()

    const { page } = await openApp(PEOPLE, {
      source: {
        async listCompanyPeople() {
          const company = await demo.listCompanyPeople()
          const [first] = company.people

          return {
            ...company,
            people: first
              ? Array.from({ length: 120 }, (_, index) => ({ ...first, id: `${index}`, name: `Person ${index + 1}` }))
              : []
          }
        }
      }
    })

    await expect.poll(() => page.getByRole("row").count()).toBe(51)
    await page.getByRole("button", { name: "Show more people" }).click()
    await expect.poll(() => page.getByRole("row").count()).toBe(101)
    await page.getByRole("searchbox", { name: "Find a person" }).fill("Person 119")
    await expect.poll(() => page.getByRole("row").count()).toBe(2)
  })

  it("can get another role and other teams", async () => {
    const { page, source } = await openApp(PEOPLE)
    await page.getByRole("combobox", { name: "Role of Kat Larsson" }).click()
    await page.getByRole("option", { name: "Admin" }).click()
    await expect.poll(async () => (await findIn(source, "kat@contoso.com"))?.role).toBe("admin")

    await page.getByRole("button", { name: "More for Kat Larsson" }).click()
    await page.getByRole("menuitem", { name: "Change teams" }).click()
    const dialog = page.getByRole("dialog")
    expect(await dialog.getByRole("button", { name: "Save" }).getAttribute("aria-disabled")).toBe("true")
    await dialog.getByRole("checkbox", { name: "Loyalty" }).click()
    await dialog.getByRole("checkbox", { name: "Payments" }).click()
    await dialog.getByRole("button", { name: "Save" }).click()
    await expect.poll(() => dialog.count()).toBe(0)

    expect((await findIn(source, "kat@contoso.com"))?.teams.map(({ name }) => name)).toEqual([
      "Design systems",
      "Payments"
    ])
  })

  it("always keep an admin", async () => {
    const { page, source } = await openApp(PEOPLE)
    await page.getByRole("combobox", { name: "Role of Mona Kane" }).click()
    await page.getByRole("option", { name: "Reviewer" }).click()
    await expect.poll(async () => (await findIn(source, "mona@contoso.com"))?.role).toBe("reviewer")

    await page.getByRole("combobox", { name: "Role of Ada Kowalski" }).click()
    await page.getByRole("option", { name: "Viewer", exact: true }).click()
    await expect.poll(isShown(page.getByText("Make someone else an admin first."))).toBe(true)
    expect((await findIn(source, "ada@contoso.com"))?.role).toBe("admin")
  })

  it("can be removed, and are in none of its teams after that", async () => {
    const { page, source } = await openApp(PEOPLE)
    await page.getByRole("button", { name: "More for Lydia Bauer" }).click()
    await page.getByRole("menuitem", { name: "Remove from Contoso" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click()
    await expect.poll(isShown(page.getByRole("row", { name: "Lydia Bauer" }))).toBe(false)

    const team = await source.loadCompanyTeam("internal-tools")
    expect(team?.people.map(({ person }) => person.name)).toEqual(["Robert Tolbert", "Erik Nason"])
  })

  it("can only be looked at by everyone else", async () => {
    const demo = createDemoSource()

    const { page } = await openApp(PEOPLE, {
      source: {
        listCompanyPeople: async () => ({ ...(await demo.listCompanyPeople()), canChange: false }),
        listCompanyTeams: async () => ({ ...(await demo.listCompanyTeams()), canChange: false })
      }
    })

    await page.getByRole("row", { name: "Kat Larsson" }).waitFor()
    expect(await page.getByRole("combobox", { name: /^Role of/u }).count()).toBe(0)
    expect(await page.getByRole("button", { name: /^More for/u }).count()).toBe(0)
    expect(await page.getByRole("button", { name: "Invite people" }).count()).toBe(0)
  })

  it("say so where the list isn’t available", async () => {
    const { page } = await openApp(PEOPLE, {
      source: { listCompanyPeople: async () => notImplemented("companyPeople") }
    })

    await expect.poll(isShown(page.getByText("The list of people isn’t available yet"))).toBe(true)
  })
})

describe("a guest", () => {
  it("can become a member", async () => {
    const { page, source } = await openApp(PEOPLE)
    await page.getByRole("button", { name: "More for Cecil Folk" }).click()
    await page.getByRole("menuitem", { name: "Make member" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Make member" }).click()
    await expect.poll(async () => (await findIn(source, "cecil@fabrikam.com"))?.guestOf).toBeNull()
  })
})

describe("an invitation", () => {
  it("goes to several colleagues at once, with their role and teams", async () => {
    const invitePeople = vi.fn<ReviewSource["invitePeople"]>().mockResolvedValue()
    const { page } = await openApp(PEOPLE, { source: { invitePeople } })
    await page.getByRole("button", { name: "Invite people" }).click()
    const dialog = page.getByRole("dialog")
    const field = dialog.getByRole("combobox", { name: "Email addresses" })
    await field.pressSequentially("lee@contoso.com,")
    await field.pressSequentially("Jae@contoso.com")
    await field.press("Enter")

    await dialog.getByRole("combobox", { name: "Role" }).click()
    await page.getByRole("option", { name: "Viewer", exact: true }).click()
    await dialog.getByRole("combobox", { name: "Teams" }).click()
    await page.getByRole("menuitemcheckbox", { name: "Booking" }).click()
    await page.keyboard.press("Escape")
    await dialog.getByRole("button", { name: "Send invitations" }).click()

    await expect
      .poll(() => invitePeople.mock.calls)
      .toEqual([
        [{ emails: ["lee@contoso.com", "jae@contoso.com"], role: "viewer", teamIds: ["booking"], projectId: null }]
      ])

    await expect.poll(isShown(page.getByText("2 invitations sent"))).toBe(true)
  })

  it("lets someone from outside open one project, once it is chosen", async () => {
    const { page, source } = await openApp(PEOPLE)
    await page.getByRole("button", { name: "Invite people" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("combobox", { name: "Email addresses" }).fill("amari@fabrikam.org")
    await dialog.getByRole("combobox", { name: "Can open" }).waitFor()
    expect(await dialog.getByRole("combobox", { name: "Teams" }).count()).toBe(0)

    await dialog.getByRole("button", { name: "Send invitation" }).click()
    await expect.poll(isShown(dialog.getByRole("alert").getByText("Choose a project"))).toBe(true)

    await dialog.getByRole("combobox", { name: "Project" }).click()
    await page.getByRole("option", { name: "Contoso Air booking" }).click()
    await dialog.getByRole("button", { name: "Send invitation" }).click()
    await expect.poll(isShown(page.getByRole("row", { name: "amari@fabrikam.org" }))).toBe(true)
    expect((await findIn(source, "amari@fabrikam.org"))?.guestOf?.name).toBe("Contoso Air booking")
  })

  it("isn’t sent to someone who is there already, or to colleagues and outsiders at once", async () => {
    const invitePeople = vi.fn<ReviewSource["invitePeople"]>().mockResolvedValue()
    const { page } = await openApp(PEOPLE, { source: { invitePeople } })
    await page.getByRole("button", { name: "Invite people" }).click()
    const dialog = page.getByRole("dialog")
    const field = dialog.getByRole("combobox", { name: "Email addresses" })
    await field.fill("kat@contoso.com")
    await expect.poll(isShown(dialog.getByText("kat@contoso.com is on the list already."))).toBe(true)
    await dialog.getByRole("button", { name: "Send invitation" }).click()

    await dialog.getByRole("option", { name: "kat@contoso.com" }).click()
    await field.fill("lee@contoso.com amari@fabrikam.org ")
    await expect.poll(isShown(dialog.getByText("Invite people from outside Contoso on their own."))).toBe(true)
    await dialog.getByRole("button", { name: "Send invitations" }).click()
    expect(invitePeople).not.toHaveBeenCalled()
  })

  it("can be sent again and taken back", async () => {
    const { page, source } = await openApp(PEOPLE)
    const openMenu = () => page.getByRole("button", { name: "More for sam@fabrikam.com" }).click()
    await openMenu()
    await page.getByRole("menuitem", { name: "Send again" }).click()
    await expect.poll(isShown(page.getByText("Invited, 7 days left"))).toBe(true)

    await openMenu()
    await page.getByRole("menuitem", { name: "Take back invitation" }).click()
    await expect.poll(() => findIn(source, "sam@fabrikam.com")).toBeUndefined()
  })
})
