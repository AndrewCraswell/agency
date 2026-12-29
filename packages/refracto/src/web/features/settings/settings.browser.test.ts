import type { Page } from "playwright"
import { describe, expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import { demoSignIn, refuse } from "../../../../demo/demoSignIn.ts"
import type { OrganizationDomain } from "../../../review/model.ts"
import { notImplemented } from "../../../review/notImplemented.ts"
import { ReviewRefusedError } from "../../../review/reviewRefused.ts"
import type { ReviewSource } from "../../../review/source.ts"
import { withoutSignIn, type SignInAnswers } from "../../../review/withoutSignIn.ts"
import { isShown, pathOf, prepareApp } from "../../testing/prepareApp.ts"
import { failsToAnswer, neverAnswers } from "../../testing/sources.ts"

const openApp = prepareApp()

async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label }).click()
  await page.getByRole("option", { name: option }).click()
}

const listRules = async (source: ReviewSource, isOptional: boolean) =>
  (await source.loadReviewSettings()).rules
    .filter((rule) => rule.isOptional === isOptional)
    .map(({ reviewer, condition }) => {
      switch (reviewer.kind) {
        case "group":
          return `${reviewer.group.name}: ${condition}`
        case "person":
          return `${reviewer.person.name}: ${condition}`
        case "added":
        case "owners":
          return reviewer.kind
      }
    })

describe("moving between the settings", () => {
  it("keeps the page in the address, so that Back returns to the last one", async () => {
    const { page } = await openApp("/settings")
    const heading = (name: string) => page.getByRole("heading", { level: 2, name })
    await page.getByRole("link", { name: "Reviews" }).click()
    await expect.poll(isShown(heading("Who reviews"))).toBe(true)

    await page.goBack()
    await expect.poll(isShown(heading("Open changes in"))).toBe(true)
  })

  it("shows the pages as tabs in a small window", async () => {
    const { page } = await openApp("/settings", { width: 390 })
    await page.getByRole("tab", { name: "Project" }).click()

    await expect.poll(isShown(page.getByRole("heading", { level: 2, name: "Modes" }))).toBe(true)
  })

  it("is one click away from the notifications and from the team", async () => {
    const { page, goTo } = await openApp("/library")
    await page.getByRole("button", { name: /^Notifications/ }).click()
    await page.getByRole("link", { name: "Choose what reaches you" }).click()
    await expect.poll(isShown(page.getByRole("heading", { level: 2, name: "Email me when" }))).toBe(true)

    await goTo("/team")
    await page.getByRole("link", { name: "Review rules" }).click()
    await expect.poll(isShown(page.getByRole("heading", { level: 2, name: "Who reviews" }))).toBe(true)
  })
})

describe("someone’s own preferences", () => {
  it("open a change in the chosen view from then on", async () => {
    const { page, goTo } = await openApp("/settings")
    await page.getByRole("radio", { name: "Slider" }).check({ force: true })
    await goTo("/runs/1042/button--primary")

    await expect.poll(() => page.getByRole("radio", { name: "Slider" }).isChecked()).toBe(true)
  })

  it("ask for a folder only when the editor is on this computer", async () => {
    const { page } = await openApp("/settings")
    const folder = page.getByRole("textbox", { name: "Project folder" })
    await expect.poll(isShown(folder)).toBe(true)

    await choose(page, "Open code in", "VS Code for the web")
    await expect.poll(() => folder.count()).toBe(0)
  })
})

describe("connected accounts", () => {
  it("say where the account can approve", async () => {
    const { page } = await openApp("/settings?tab=accounts")
    const card = (name: string) => page.getByRole("group", { name })
    await expect.poll(isShown(card("Contoso forms").getByText("Can approve"))).toBe(true)
    await expect.poll(isShown(card("Contoso Air booking").getByText("Can look"))).toBe(true)

    await page.getByRole("link", { name: "See all" }).click()
    await expect.poll(pathOf(page)).toBe("/projects")
  })

  it("can be disconnected, and connected again from the same page", async () => {
    const { page } = await openApp("/settings?tab=accounts")
    await page.getByRole("button", { name: "More for GitHub" }).click()
    await page.getByRole("menuitem", { name: "Disconnect" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Disconnect" }).click()

    await expect.poll(isShown(page.getByText("GitHub is disconnected"))).toBe(true)
    await expect.poll(() => page.getByRole("dialog").count()).toBe(0)

    await page.getByRole("link", { name: "Connect GitHub" }).click()
    await expect.poll(isShown(page.getByText("Connected", { exact: true }))).toBe(true)
    expect(new URL(page.url()).searchParams.get("tab")).toBe("accounts")
  })

  it("are asked for again on the page for a new project after disconnecting", async () => {
    let isConnected = true
    const demo = createDemoSource()

    const { page } = await openApp("/projects/new", {
      source: {
        loadNewProjectOptions: async () => ({ ...(await demo.loadNewProjectOptions()), isConnected })
      },
      signIn: async (request) => {
        isConnected &&= request.method !== "DELETE"

        return demoSignIn(request)
      }
    })

    const connect = page.getByRole("link", { name: "Connect GitHub" })
    await page.getByRole("searchbox", { name: "Find a repository" }).waitFor()
    await page.getByRole("link", { name: "Settings" }).click()
    await page.getByRole("link", { name: "Connected accounts" }).click()
    await page.getByRole("button", { name: "More for GitHub" }).click()
    await page.getByRole("menuitem", { name: "Disconnect" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Disconnect" }).click()
    await expect.poll(isShown(page.getByText("GitHub is disconnected"))).toBe(true)

    await page.goBack()
    await page.goBack()
    await expect.poll(pathOf(page)).toBe("/projects/new")
    await expect.poll(isShown(connect)).toBe(true)
  })

  it("stay connected while GitHub isn’t answering", async () => {
    const signIn: SignInAnswers = async (request) =>
      request.method === "DELETE" ? refuse(503, "GitHub isn’t answering right now.") : demoSignIn(request)

    const { page } = await openApp("/settings?tab=accounts", { signIn })
    await page.getByRole("button", { name: "More for GitHub" }).click()
    await page.getByRole("menuitem", { name: "Disconnect" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("button", { name: "Disconnect" }).click()
    await expect.poll(isShown(dialog.getByText("GitHub isn’t answering right now."))).toBe(true)

    await dialog.getByRole("button", { name: "Cancel" }).click()
    await expect.poll(isShown(page.getByText("Connected", { exact: true }))).toBe(true)
  })

  it("let someone choose which GitHub account to use", async () => {
    const { page } = await openApp("/settings?tab=accounts")
    await page.getByRole("button", { name: "More for GitHub" }).click()
    const href = await page.getByRole("menuitem", { name: "Use another account" }).getAttribute("href")

    expect(href).toBe("/auth/connections/github.com?page=%2Fsettings%3Ftab%3Daccounts&choose=account")
  })

  it("aren’t needed on someone’s own computer", async () => {
    const { page } = await openApp("/settings?tab=accounts", { signIn: withoutSignIn })

    await expect.poll(isShown(page.getByText("You don’t need an account here"))).toBe(true)
  })
})

describe("the guests of a project", () => {
  it("can be invited, and taken back", async () => {
    const { page, source } = await openApp("/settings?tab=project")
    await page.getByRole("button", { name: "Invite guest" }).click()
    const dialog = page.getByRole("dialog", { name: "Invite a guest to Contoso design system" })
    await dialog.getByRole("button", { name: "Invite" }).click()
    await expect.poll(isShown(dialog.getByText("Enter an email address"))).toBe(true)

    await dialog.getByRole("textbox", { name: "Email address" }).fill("lee@fabrikam.com")
    await dialog.getByRole("combobox", { name: "Role" }).click()
    await page.getByRole("option", { name: "Viewer", exact: true }).click()
    await dialog.getByRole("button", { name: "Invite" }).click()

    const lee = page.getByRole("listitem").filter({ hasText: "lee@fabrikam.com" })
    await expect.poll(() => lee.innerText()).toContain("Invited, 7 days left")
    expect(await lee.innerText()).toContain("Viewer")

    const { people } = await source.listOrganizationPeople()
    expect(people.find(({ email }) => email === "lee@fabrikam.com")?.guestOf?.name).toBe("Contoso design system")

    await page.getByRole("button", { name: "More for lee@fabrikam.com" }).click()
    await page.getByRole("menuitem", { name: "Take back invitation" }).click()
    await expect.poll(() => lee.count()).toBe(0)
  })

  it("aren’t invited before the organization’s domains are there", async () => {
    const demo = createDemoSource()
    const sent: string[] = []
    let isBroken = true

    const { page } = await openApp("/settings?tab=project", {
      source: {
        async loadOrganization() {
          if (isBroken) {
            return failsToAnswer()
          }

          const organization = await demo.loadOrganization()

          return {
            ...organization,
            domains: ["contoso.com", "contoso.dev"].map((name) => ({
              name,
              state: "verified" as const,
              checkedAt: null,
              record: null,
              isShared: false
            }))
          }
        },
        async invitePeople({ emails }) {
          sent.push(...emails)
        }
      }
    })

    await page.getByRole("button", { name: "Invite guest" }).click()
    const dialog = page.getByRole("dialog", { name: "Invite a guest to Contoso design system" })
    await dialog.getByText("The organization’s domains didn’t load").waitFor()
    await dialog.getByRole("textbox", { name: "Email address" }).fill("lee@contoso.dev")
    await page.keyboard.press("Enter")
    expect(await dialog.getByRole("button", { name: "Invite" }).getAttribute("aria-disabled")).toBe("true")

    isBroken = false
    await dialog.getByRole("button", { name: "Try again" }).click()
    await expect.poll(() => dialog.getByRole("button", { name: "Try again" }).count()).toBe(0)
    await dialog.getByRole("button", { name: "Invite" }).click()
    await expect.poll(isShown(dialog.getByText("People at Contoso can’t be guests."))).toBe(true)
    expect(sent).toEqual([])
  })

  it("leave the list when they are removed or become members", async () => {
    const { page } = await openApp("/settings?tab=project")
    const cecil = page.getByRole("listitem").filter({ hasText: "Cecil Folk" })
    await expect.poll(() => cecil.innerText()).toContain("Joined ")

    await page.getByRole("button", { name: "More for Cecil Folk" }).click()
    await page.getByRole("menuitem", { name: "Make member" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Make member" }).click()
    await expect.poll(() => cecil.count()).toBe(0)
  })

  it("can only be looked at by people who can’t invite", async () => {
    const demo = createDemoSource()

    const { page } = await openApp("/settings?tab=project", {
      source: { listOrganizationPeople: async () => ({ ...(await demo.listOrganizationPeople()), canChange: false }) }
    })

    await expect.poll(isShown(page.getByText("Cecil Folk"))).toBe(true)
    expect(await page.getByRole("button", { name: "Invite guest" }).count()).toBe(0)
    expect(await page.getByRole("button", { name: "More for Cecil Folk" }).count()).toBe(0)
  })
})

describe("the project", () => {
  it("can have another name, everywhere", async () => {
    const { page } = await openApp("/settings?tab=project")
    await page.getByRole("button", { name: "Rename the project" }).click()
    await page.getByRole("textbox", { name: "Name" }).fill("Contoso UI")
    await page.getByRole("dialog").getByRole("button", { name: "Rename" }).click()

    await expect.poll(() => page.getByRole("dialog").count()).toBe(0)
    await expect.poll(isShown(page.getByRole("main").getByText("Contoso UI").first())).toBe(true)
    await expect.poll(() => page.getByText("Contoso design system").count()).toBe(0)
  })

  it("can move to another folder", async () => {
    const { page } = await openApp("/settings?tab=project")
    await page.getByRole("button", { name: "Change the folder" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Choose" }).click()

    await expect.poll(isShown(page.getByText("Top of the repository"))).toBe(true)
  })

  it("asks before everyone in the organization can open it", async () => {
    const { page } = await openApp("/settings?tab=project")
    const audience = page.getByRole("combobox", { name: "Who can open it" })
    await audience.click()
    await page.getByRole("menuitemcheckbox", { name: "Booking" }).click()
    await expect.poll(async () => audience.textContent()).toBe("Booking, Design systems")

    await page.getByRole("menuitemcheckbox", { name: "Everyone at Contoso" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click()
    await expect.poll(async () => audience.textContent()).toBe("Booking, Design systems")

    await audience.click()
    await page.getByRole("menuitemcheckbox", { name: "Everyone at Contoso" }).click()
    await page.getByRole("button", { name: "Open to everyone" }).click()
    await expect.poll(async () => audience.textContent()).toBe("Everyone at Contoso")
  })

  it("shows what is saved when an earlier change fails after a later one", async () => {
    const demo = createDemoSource()
    const first = Promise.withResolvers<void>()
    let saved = 0

    const { page } = await openApp("/settings?tab=project", {
      source: {
        loadProjectDetails: () => demo.loadProjectDetails(),
        async updateProject(change) {
          if (change.teamIds?.length === 2) {
            await first.promise
          }

          await demo.updateProject(change)
          saved += 1
        }
      }
    })

    const audience = page.getByRole("combobox", { name: "Who can open it" })
    await audience.click()
    await page.getByRole("menuitemcheckbox", { name: "Booking" }).click()
    await page.getByRole("menuitemcheckbox", { name: "Loyalty" }).click()
    await expect.poll(() => saved).toBe(1)

    first.reject(new Error("The server stopped."))
    await expect.poll(isShown(page.getByText("The change wasn’t saved"))).toBe(true)
    await expect.poll(async () => audience.textContent()).toBe("Booking, Design systems, Loyalty")
  })

  it("is gone from the projects after deleting it", async () => {
    const { page } = await openApp("/settings?tab=project")
    const card = (name: string) => page.getByRole("group", { name })
    await page.getByRole("button", { name: "Delete" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click()

    await expect.poll(pathOf(page)).toBe("/projects")
    await expect.poll(isShown(card("Contoso forms"))).toBe(true)
    expect(await card("Contoso design system").count()).toBe(0)
  })

  it("can only be looked at by people who can’t change it", async () => {
    const demo = createDemoSource()
    const loadProjectDetails = async () => ({ ...(await demo.loadProjectDetails()), canChange: false })
    const { page } = await openApp("/settings?tab=project", { source: { loadProjectDetails } })

    await expect.poll(isShown(page.getByText("packages/design-system"))).toBe(true)
    expect(await page.getByRole("button", { name: /Rename|Change|Delete/ }).count()).toBe(0)
  })

  it("leaves out what the files on someone’s own computer say", async () => {
    const { page } = await openApp("/settings?tab=project", {
      source: { loadProjectDetails: async () => notImplemented("projectDetails") }
    })

    await expect.poll(isShown(page.getByText("Block new accessibility issues"))).toBe(true)
    expect(await page.getByText("Who can open it").count()).toBe(0)
  })
})

describe("what a project’s runs let pass", () => {
  const LIMIT = "Ignore changes smaller than"
  const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true })

  it("changes in a pull request, and says what runs use until then", async () => {
    const { page, source } = await openApp("/settings?tab=project")
    await choose(page, LIMIT, "0.50%")
    await expect.poll(isShown(page.getByText("Now 0.10%"))).toBe(true)
    await button(page, "Open pull request").click()

    const link = page.getByRole("link", { name: "View pull request" })
    await expect.poll(isShown(link)).toBe(true)
    expect(await link.getAttribute("href")).toBe("https://github.com/contoso/web-ui/pull/128995")
    expect(await page.getByText("Now 0.10%").count()).toBe(1)
    expect(await button(page, "Discard").count()).toBe(0)
    expect((await source.loadChecks()).proposal?.settings).toEqual({
      ignoreBelowPercent: 0.5,
      flakyAfterRuns: 3,
      blocksNewIssues: true
    })

    await page.getByRole("switch", { name: "Block new accessibility issues" }).click()
    await button(page, "Update pull request").click()
    await expect.poll(async () => (await source.loadChecks()).proposal?.settings.blocksNewIssues).toBe(false)
    await expect.poll(() => button(page, "Update pull request").count()).toBe(0)
  })

  it("goes back to what it was", async () => {
    const { page } = await openApp("/settings?tab=project")
    await choose(page, LIMIT, "Ignore nothing")
    await button(page, "Discard").click()

    await expect.poll(() => page.getByRole("combobox", { name: LIMIT }).textContent()).toContain("0.10%")
    expect(await button(page, "Open pull request").count()).toBe(0)
  })

  it("keeps the changes when the pull request can’t be opened", async () => {
    const { page } = await openApp("/settings?tab=project", {
      source: { openChecksPullRequest: async () => ({ kind: "branchRefused" }) }
    })

    await choose(page, LIMIT, "0.50%")
    await button(page, "Open pull request").click()

    await expect.poll(isShown(page.getByText("contoso/web-ui doesn’t let Refracto add a branch."))).toBe(true)
    await expect.poll(isShown(button(page, "Open pull request"))).toBe(true)
    await expect.poll(isShown(page.getByText("Now 0.10%"))).toBe(true)
  })

  it("can only be looked at by people who can’t push", async () => {
    const demo = createDemoSource()
    const refusal = "On GitHub, you can look at contoso/web-ui but not push to it."

    const { page } = await openApp("/settings?tab=project", {
      source: { loadChecks: async () => ({ ...(await demo.loadChecks()), refusal }) }
    })

    await expect.poll(isShown(page.getByText(refusal))).toBe(true)
    expect(await page.getByRole("combobox", { name: LIMIT }).isDisabled()).toBe(true)
  })

  it("asks people to connect GitHub, and brings them back to this page", async () => {
    const { page } = await openApp("/settings?tab=project", {
      source: {
        loadChecks: async () => {
          throw new ReviewRefusedError("notConnected", "Connect your GitHub account to see and change these settings.")
        }
      }
    })

    const link = page.getByRole("link", { name: "Connect GitHub" })
    await expect.poll(isShown(link)).toBe(true)
    expect(new URL((await link.getAttribute("href")) ?? "", page.url()).searchParams.get("page")).toBe(
      "/settings?tab=project"
    )
  })
})

describe("the organization", () => {
  const actions = (page: Page) => ({
    addDomain: async (domain: string) => {
      await page.getByRole("button", { name: "Add domain" }).click()
      await page.getByRole("textbox", { name: "Domain" }).fill(domain)
      await page.getByRole("button", { name: "Next" }).click()
    }
  })

  it("can have another name, also in its projects", async () => {
    const { page, source } = await openApp("/settings?tab=organization")
    await page.getByRole("button", { name: "Rename the organization" }).click()
    await page.getByRole("textbox", { name: "Name" }).fill("Contoso Group")
    await page.getByRole("dialog").getByRole("button", { name: "Rename" }).click()
    await expect.poll(() => page.getByRole("dialog").count()).toBe(0)

    await page.getByRole("link", { name: "Project", exact: true }).click()
    await page.getByRole("combobox", { name: "Who can open it" }).click()
    await expect.poll(isShown(page.getByText("Everyone at Contoso Group"))).toBe(true)

    const [listed] = await source.listProjects("")
    const [offered] = (await source.loadNewProjectOptions()).organizations
    expect([listed?.name, offered?.name]).toEqual(["Contoso Group", "Contoso Group"])
  })

  it("shows the record of a new domain until it is found", async () => {
    const { page, source } = await openApp("/settings?tab=organization")
    await actions(page).addDomain("ada@contoso-travel.com")
    await expect.poll(isShown(page.getByText("Add this record to contoso-travel.com"))).toBe(true)

    await source.checkDomain("contoso-travel.com")
    await expect.poll(isShown(page.getByText("contoso-travel.com is verified")), { timeout: 10_000 }).toBe(true)
  })

  it("shows the new record when someone looks for it again", async () => {
    const demo = createDemoSource()
    const [verified, waiting] = (await demo.loadOrganization()).domains
    const { name, value } = waiting!.record!
    const old: OrganizationDomain = { ...waiting!, state: "notFound", record: { name, value: "the-old-value" } }

    const { page } = await openApp("/settings?tab=organization", {
      source: {
        loadOrganization: async () => ({ ...(await demo.loadOrganization()), domains: [verified!, old] }),
        checkDomain: async () => waiting!
      }
    })

    await page.getByRole("button", { name: "Check contoso-air.com again" }).click()
    const dialog = page.getByRole("dialog", { name: "Add this record to contoso-air.com" })
    await expect.poll(isShown(dialog.getByText(value))).toBe(true)
    expect(await dialog.getByText("the-old-value").count()).toBe(0)
  })

  it("can’t have a domain twice, or one where anyone can get an address", async () => {
    const { page } = await openApp("/settings?tab=organization")
    await actions(page).addDomain("gmail.com")
    await expect.poll(isShown(page.getByText(/^Anyone can have a gmail.com address/))).toBe(true)

    await page.getByRole("textbox", { name: "Domain" }).fill("contoso.com")
    await page.getByRole("button", { name: "Next" }).click()
    await expect.poll(isShown(page.getByText("You already have contoso.com."))).toBe(true)
  })

  it("keeps no domain that someone removed", async () => {
    const { page, source } = await openApp("/settings?tab=organization")
    await page.getByRole("button", { name: "More for contoso-air.com" }).click()
    await page.getByRole("menuitem", { name: "Remove" }).click()
    await page.getByRole("button", { name: "Remove domain" }).click()

    await expect.poll(() => page.getByText("contoso-air.com").count()).toBe(0)
    expect((await source.loadOrganization()).domains.map(({ name }) => name)).toEqual(["contoso.com"])
  })

  it("can only be looked at by people who can’t change it", async () => {
    const demo = createDemoSource()
    const loadOrganization = async () => ({ ...(await demo.loadOrganization()), canChange: false })
    const { page } = await openApp("/settings?tab=organization", { source: { loadOrganization } })

    await expect.poll(isShown(page.getByText("contoso-air.com"))).toBe(true)
    const main = page.getByRole("main")
    expect(await main.getByRole("button", { name: /Rename|Add|Show|More/ }).count()).toBe(0)
    expect(await main.getByRole("combobox").count()).toBe(0)
  })

  it("says what didn’t load, and loads it again", async () => {
    const demo = createDemoSource()
    let isDown = true

    const { page } = await openApp("/settings?tab=organization", {
      source: {
        async loadOrganization() {
          if (isDown) {
            throw new Error("The server is down.")
          }

          return demo.loadOrganization()
        }
      }
    })

    await expect.poll(isShown(page.getByText("Your organization’s settings didn’t load"))).toBe(true)
    isDown = false
    await page.getByRole("button", { name: "Try again" }).click()
    await expect.poll(isShown(page.getByText("contoso-air.com"))).toBe(true)
  })

  it("isn’t in the list where there is no organization to set up", async () => {
    const { page } = await openApp("/settings", {
      source: { loadOrganization: async () => notImplemented("organizationSettings") }
    })

    await expect.poll(isShown(page.getByRole("link", { name: "Reviews" }))).toBe(true)
    expect(await page.getByRole("link", { name: "Organization" }).count()).toBe(0)
  })
})

describe("emails", () => {
  it("are saved, and shown the way they arrive", async () => {
    const { page, source } = await openApp("/settings?tab=notifications")
    await page.getByRole("switch", { name: "Someone answers you" }).click()
    await expect.poll(isShown(page.getByText("Lydia Bauer answered you"))).toBe(true)

    await choose(page, "Send it", "Once a day, at 9:00")
    await expect.poll(isShown(page.getByText("Your day on Refracto"))).toBe(true)
    await expect
      .poll(() => source.loadEmailSettings())
      .toEqual({ topics: ["mention", "reply", "review", "outcome"], pace: "daily" })
  })

  it("can all be turned off", async () => {
    const { page, source } = await openApp("/settings?tab=notifications")

    for (const name of ["Someone mentions you", "A review waits for you", /^Your run is approved/]) {
      await page.getByRole("switch", { name }).click()
    }

    await expect.poll(isShown(page.getByText("No email", { exact: true }))).toBe(true)
    expect(await page.getByRole("combobox", { name: "Send it" }).isDisabled()).toBe(true)
    await expect.poll(async () => (await source.loadEmailSettings()).topics).toEqual([])
  })

  it("go back to what is saved when a change doesn’t arrive", async () => {
    const { page } = await openApp("/settings?tab=notifications", { source: { saveEmailSettings: failsToAnswer } })
    const mentions = page.getByRole("switch", { name: "Someone mentions you" })
    await mentions.click()

    await expect.poll(isShown(page.getByText("The change wasn’t saved"))).toBe(true)
    await expect.poll(() => mentions.isChecked()).toBe(true)
  })

  it("say that they aren’t available where nobody can sign in", async () => {
    const { page } = await openApp("/settings?tab=notifications", {
      source: { loadEmailSettings: async () => notImplemented("emails") }
    })

    await expect.poll(isShown(page.getByText("Emails aren’t available yet"))).toBe(true)
  })
})

describe("review rules", () => {
  it("can be added with the keyboard, by typing a name", async () => {
    const { page, source } = await openApp("/settings?tab=reviews")
    const add = page.getByRole("button", { name: "Add a rule" })
    await add.press("Enter")
    await page.getByRole("combobox", { name: "Who is asked" }).fill("kat larsson")
    await choose(page, "When", "New accessibility issues")
    const submit = page.getByRole("button", { name: "Add rule" })
    await expect.poll(() => submit.getAttribute("aria-disabled")).not.toBe("true")
    await submit.press("Enter")

    await expect
      .poll(() => listRules(source, false))
      .toEqual(["owners", "Accessibility crew: look", "Kat Larsson: issues"])
    await expect.poll(() => add.evaluate((button) => button === document.activeElement)).toBe(true)
  })

  it("offer only people who fit the typed name while the next names load", async () => {
    const demo = createDemoSource()
    const findPeople: ReviewSource["findPeople"] = (text) => (text ? neverAnswers() : demo.findPeople(text))
    const { page } = await openApp("/settings?tab=reviews", { source: { findPeople } })
    await page.getByRole("button", { name: "Add a rule" }).click()
    const field = page.getByRole("combobox", { name: "Who is asked" })
    await field.click()
    await page.getByRole("option", { name: "Kat Larsson" }).waitFor()

    await field.fill("dais")

    await expect.poll(() => page.getByRole("option").allInnerTexts()).toEqual(["Daisy Phillips"])
  })

  it("can be changed, made optional, and removed", async () => {
    const { page, source } = await openApp("/settings?tab=reviews")
    const more = page.getByRole("button", { name: "More for Accessibility crew" })
    await more.click()
    await page.getByRole("menuitem", { name: "Change" }).click()
    await choose(page, "When", "Every run")
    await page.getByRole("button", { name: "Save" }).click()
    await expect.poll(() => listRules(source, false)).toEqual(["owners", "Accessibility crew: always"])

    await more.click()
    await page.getByRole("menuitem", { name: "Make optional" }).click()
    const optional = page.getByRole("list", { name: "Optional" })
    await expect.poll(isShown(optional.getByText("Accessibility crew"))).toBe(true)
    await expect.poll(() => more.evaluate((button) => button === document.activeElement)).toBe(true)

    await more.click()
    await page.getByRole("menuitem", { name: "Remove" }).click()
    await expect.poll(() => listRules(source, true)).toEqual(["Elvia Atkins: new", "added"])
  })

  it("keep the owners, who can only become optional", async () => {
    const { page } = await openApp("/settings?tab=reviews")
    await page.getByRole("button", { name: "More for Owners of what changed" }).click()

    await expect.poll(() => page.getByRole("menuitem").allInnerTexts()).toEqual(["Make optional"])
  })

  it("show the first five of many", async () => {
    const { page } = await openApp("/settings?tab=reviews", { source: createDemoSource({ isCrowded: true }) })
    const required = page.getByRole("list", { name: "Required" }).getByRole("listitem")
    await expect.poll(() => required.count()).toBe(5)

    await page.getByRole("button", { name: "Show 3 more" }).click()
    await expect.poll(() => required.count()).toBe(8)
  })

  it("decide how many people a run needs", async () => {
    const { page, source } = await openApp("/settings?tab=reviews")
    const three = page.getByRole("radio", { name: "3 people" })
    await three.click({ force: true })

    await expect.poll(() => three.isChecked()).toBe(true)
    await expect.poll(async () => (await source.loadReviewSettings()).neededApprovals).toBe(3)
  })

  it("let a run through that already has enough approvals when it needs fewer", async () => {
    const source = createDemoSource()
    await source.updateReviewSettings({ neededApprovals: 3 })
    await source.submitReview("1041", { verdicts: {}, acceptedIssues: {}, note: "" })
    expect(await source.loadRun("1041")).toMatchObject({ outcome: "review" })
    const { page } = await openApp("/settings?tab=reviews", { source })

    await page.getByRole("radio", { name: "2 people" }).click({ force: true })

    await expect.poll(async () => (await source.loadRun("1041"))?.outcome).toBe("approved")
  })
})
