import { describe, expect, it, vi } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { notImplemented } from "../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../review/source.ts"
import { isShown, prepareApp } from "../../testing/prepareApp.ts"

const openApp = prepareApp()
const PEOPLE = "/team?tab=people"

const findIn = async (source: ReviewSource, email: string) =>
  (await source.listOrganizationPeople()).people.find((person) => person.email === email)

describe("the people in an organization", () => {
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
        async listOrganizationPeople() {
          const organization = await demo.listOrganizationPeople()
          const [first] = organization.people

          return {
            ...organization,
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

    const team = await source.loadOrganizationTeam("internal-tools")
    expect(team?.people.map(({ person }) => person.name)).toEqual(["Robert Tolbert", "Erik Nason"])
    expect((await source.findPeople("lydia")).people).toEqual([])
    await expect(source.addTeamPeople("internal-tools", ["lydia"])).rejects.toThrow(
      "Invite Lydia Bauer to Contoso first."
    )
  })

  it("can only be looked at by everyone else", async () => {
    const demo = createDemoSource()

    const { page } = await openApp(PEOPLE, {
      source: {
        listOrganizationPeople: async () => ({ ...(await demo.listOrganizationPeople()), canChange: false }),
        listOrganizationTeams: async () => ({ ...(await demo.listOrganizationTeams()), canChange: false })
      }
    })

    await page.getByRole("row", { name: "Kat Larsson" }).waitFor()
    expect(await page.getByRole("combobox", { name: /^Role of/u }).count()).toBe(0)
    expect(await page.getByRole("button", { name: /^More for/u }).count()).toBe(0)
    expect(await page.getByRole("button", { name: "Invite people" }).count()).toBe(0)

    await page.getByRole("tab", { name: "Reviews" }).click()
    await page.getByRole("button", { name: "Review rules" }).waitFor()
    expect(await page.getByRole("button", { name: "Invite people" }).count()).toBe(0)
  })

  it("aren’t invited by someone who is alone and can’t invite", async () => {
    const demo = createDemoSource()

    const { page } = await openApp("/team", {
      source: {
        listTeam: async () => (await demo.listTeam()).slice(0, 1),
        listOrganizationTeams: async () => ({ ...(await demo.listOrganizationTeams()), canChange: false })
      }
    })

    await expect.poll(isShown(page.getByText("An admin can invite the people who own components."))).toBe(true)
    expect(await page.getByRole("button", { name: "Invite people" }).count()).toBe(0)
  })

  it("say so where the list isn’t available", async () => {
    const { page } = await openApp(PEOPLE, {
      source: { listOrganizationPeople: async () => notImplemented("organizationPeople") }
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

  it("can be found for a team right after that", async () => {
    const { page } = await openApp("/team/booking")
    const dialog = page.getByRole("dialog")

    async function findCecil() {
      await page.getByRole("button", { name: "Add people" }).click()
      await dialog.getByRole("searchbox", { name: "Find a person" }).fill("cecil")
    }

    await findCecil()
    await expect.poll(isShown(dialog.getByText("Nothing is called “cecil”"))).toBe(true)
    await dialog.getByRole("button", { name: "Cancel" }).click()

    await page.getByRole("button", { name: "Back to teams" }).click()
    await page.getByRole("tab", { name: "People" }).click()
    await page.getByRole("button", { name: "More for Cecil Folk" }).click()
    await page.getByRole("menuitem", { name: "Make member" }).click()
    await dialog.getByRole("button", { name: "Make member" }).click()
    await expect.poll(() => dialog.count()).toBe(0)

    await page.getByRole("tab", { name: "Teams" }).click()
    await page.getByRole("button", { name: "Booking" }).click()
    await findCecil()
    await expect.poll(isShown(dialog.getByRole("checkbox", { name: "Cecil Folk" }))).toBe(true)
  })

  it("isn’t offered for a team before, and neither is someone outside the organization", async () => {
    const { page } = await openApp("/team/booking")
    await page.getByRole("button", { name: "Add people" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("checkbox", { name: "Kat Larsson" }).waitFor()
    await dialog.getByRole("searchbox", { name: "Find a person" }).fill("isaac")
    await expect.poll(isShown(dialog.getByText("Nothing is called “isaac”"))).toBe(true)
  })

  it("counts as a member after that, in teams and as an admin", async () => {
    const source = createDemoSource()
    await source.changeOrganizationPerson("cecil", { isGuest: false })
    await source.changeOrganizationPerson("cecil", { role: "admin", teamIds: ["loyalty"] })
    await source.changeOrganizationPerson("ada", { role: "reviewer" })
    await source.changeOrganizationPerson("mona", { role: "reviewer" })

    const team = await source.loadOrganizationTeam("loyalty")
    expect(team?.people.map(({ person, role }) => [person.name, role])).toContainEqual(["Cecil Folk", "admin"])
    await expect(source.changeOrganizationPerson("cecil", { role: "viewer" })).rejects.toThrow(
      "Make someone else an admin"
    )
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

  it("waits for the projects, so that nobody from outside gets more than they should", async () => {
    const demo = createDemoSource()
    const invitePeople = vi.fn<ReviewSource["invitePeople"]>().mockResolvedValue()
    let canAnswer = false

    const { page } = await openApp(PEOPLE, {
      source: {
        invitePeople,
        async listOrganizationProjects() {
          if (!canAnswer) {
            throw new Error("Refracto isn’t answering.")
          }

          return demo.listOrganizationProjects()
        }
      }
    })

    await page.getByRole("button", { name: "Invite people" }).click()
    const dialog = page.getByRole("dialog")
    const field = dialog.getByRole("combobox", { name: "Email addresses" })
    await field.fill("amari@fabrikam.org")
    await expect.poll(isShown(dialog.getByText("The teams and projects didn’t load"))).toBe(true)
    await field.press("Enter")
    await field.press("Enter")
    expect(await dialog.getByRole("button", { name: "Send invitation" }).getAttribute("aria-disabled")).toBe("true")

    canAnswer = true
    await dialog.getByRole("button", { name: "Try again" }).click()
    await expect.poll(isShown(dialog.getByRole("combobox", { name: "Project" }))).toBe(true)
    expect(invitePeople).not.toHaveBeenCalled()
  })

  it("says what someone from outside can open when there are no projects", async () => {
    const { page } = await openApp(PEOPLE, { source: { listOrganizationProjects: async () => [] } })
    await page.getByRole("button", { name: "Invite people" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("combobox", { name: "Email addresses" }).fill("amari@fabrikam.org")
    const choice = dialog.getByRole("combobox", { name: "Can open" })
    await expect.poll(() => choice.textContent()).toBe("Same as everyone at Contoso")
    await choice.click()
    expect(await page.getByRole("option", { name: "Only one project" }).getAttribute("aria-disabled")).toBe("true")
  })

  it("keeps a word that isn’t an address in the field", async () => {
    const invitePeople = vi.fn<ReviewSource["invitePeople"]>().mockResolvedValue()
    const { page } = await openApp(PEOPLE, { source: { invitePeople } })
    await page.getByRole("button", { name: "Invite people" }).click()
    const dialog = page.getByRole("dialog")
    const field = dialog.getByRole("combobox", { name: "Email addresses" })
    await field.fill("kat lee@contoso.com")
    await dialog.getByRole("combobox", { name: "Role" }).waitFor()
    await dialog.getByRole("button", { name: "Send invitation" }).click()
    await expect.poll(isShown(dialog.getByText("Enter an email address"))).toBe(true)
    expect(await field.inputValue()).toBe("kat")
    expect(invitePeople).not.toHaveBeenCalled()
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
