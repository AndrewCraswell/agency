import type { Meta, StoryObj } from "@storybook/react-vite"
import { range } from "es-toolkit"
import { screen } from "storybook/test"
import { ADA_ACCOUNT, createDemoSignIn, refuse } from "../../../../../demo/demoSignIn.ts"
import type { OrganizationDetails, OrganizationPeople, OrganizationPerson } from "../../../../review/model.ts"
import { notImplemented } from "../../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { withoutSignIn, type SignInAnswers } from "../../../../review/withoutSignIn.ts"
import { failsToAnswer, neverAnswers, withLongNames, withManyModes } from "../../../testing/sources.ts"
import { SettingsPage } from "./SettingsPage.tsx"

const meta = {
  title: "Pages/Settings",
  component: SettingsPage,
  parameters: { url: "/settings" }
} satisfies Meta<typeof SettingsPage>

export default meta

type Story = StoryObj<typeof meta>

type Play = NonNullable<Story["play"]>

/** Forgets what happened after every answer, so that each story starts the same. */
const signInAsAda: SignInAnswers = (request) => createDemoSignIn(ADA_ACCOUNT)(request)

/** Answers one of the questions about the account differently from the demo. */
const answering =
  (method: string, address: string, answer: () => Promise<Response> | Response): SignInAnswers =>
  async (request) =>
    request.method === method && new URL(request.url).pathname === address ? answer() : signInAsAda(request)

const accounts = { url: "/settings?tab=accounts", signIn: signInAsAda }

const isExpired = answering("GET", "/auth/account", () =>
  Response.json({
    ...ADA_ACCOUNT,
    connections: ADA_ACCOUNT.connections.map((connection) => ({ ...connection, state: "expired" }))
  })
)

const isNotConnected = answering("GET", "/auth/account", () => Response.json({ ...ADA_ACCOUNT, connections: [] }))

const openMenu: Play = async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: "More for GitHub" }))
}

const askToDisconnect: Play = async (context) => {
  await openMenu(context)
  await context.userEvent.click(await screen.findByRole("menuitem", { name: "Disconnect" }))
  await screen.findByRole("dialog", { name: "Disconnect GitHub?" })
}

const disconnect: Play = async (context) => {
  await askToDisconnect(context)
  await context.userEvent.click(screen.getByRole("button", { name: "Disconnect" }))
}

const projectPage = { url: "/settings?tab=project" }

const organizationPage = { url: "/settings?tab=organization" }

/** The demo's organization, with something else about it. */
const withOrganization = (change: (organization: OrganizationDetails) => Partial<OrganizationDetails>) => ({
  ...organizationPage,
  source: (demo: ReviewSource) => ({
    async loadOrganization() {
      const organization = await demo.loadOrganization()

      return { ...organization, ...change(organization) }
    }
  })
})

const typeDomain =
  (domain: string): Play =>
  async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Add domain" }))
    await userEvent.type(await screen.findByRole("textbox", { name: "Domain" }), domain)
  }

const CHECKED_MS_AGO = 5 * 60 * 1000

/** The demo, with something about everyone in the organization changed. */
const withPeople = (change: (people: OrganizationPeople) => Partial<OrganizationPeople>) => ({
  ...projectPage,
  source: (demo: ReviewSource): Partial<ReviewSource> => ({
    async listOrganizationPeople() {
      const people = await demo.listOrganizationPeople()

      return { ...people, ...change(people) }
    }
  })
})

const withoutGuests = withPeople(({ people }) => ({ people: people.filter(({ guestOf }) => !guestOf) }))

/** Someone who hasn't answered yet comes first, as on the page for everyone in the organization. */
const withInvitedGuest = withPeople(({ people }) => {
  const project = people.find(({ id }) => id === "cecil")?.guestOf ?? null

  return { people: people.map((person) => (person.id === "sam" ? { ...person, guestOf: project } : person)) }
})

const withManyGuests = withPeople(({ people }) => {
  const guest = people.find(({ id }) => id === "cecil")
  const named = people.filter(({ name, guestOf }) => name && !guestOf)

  return {
    people: guest
      ? range(120).map((index): OrganizationPerson => {
          const name = named[index % named.length]?.name ?? guest.name

          return { ...guest, id: `guest-${index}`, name, email: `guest${index}@fabrikam.com` }
        })
      : []
  }
})

const openGuestMenu: Play = async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: "More for Cecil Folk" }))
}

const chooseForGuest =
  (entry: string): Play =>
  async (context) => {
    await openGuestMenu(context)
    await context.userEvent.click(await screen.findByRole("menuitem", { name: entry }))
    await screen.findByRole("dialog")
  }

const openGuestDialog: Play = async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("button", { name: "Invite guest" }))
  await screen.findByRole("dialog", { name: "Invite a guest to Contoso design system" })
}

const inviteGuest =
  (address: string): Play =>
  async (context) => {
    await openGuestDialog(context)
    await context.userEvent.type(screen.getByRole("textbox", { name: "Email address" }), address)
    await context.userEvent.click(screen.getByRole("button", { name: "Invite" }))
  }

const openAudience: Play = async ({ canvas, userEvent }) => {
  await userEvent.click(await canvas.findByRole("combobox", { name: "Who can open it" }))
}

export const Preferences: Story = {}

export const Notifications: Story = { parameters: { url: "/settings?tab=notifications" } }

export const LoadingNotifications: Story = {
  parameters: { url: "/settings?tab=notifications", source: () => ({ loadEmailSettings: neverAnswers }) }
}

export const NotificationsUnavailable: Story = {
  parameters: { url: "/settings?tab=notifications", source: () => ({ loadEmailSettings: failsToAnswer }) }
}

export const NotificationsNotAvailableYet: Story = {
  parameters: {
    url: "/settings?tab=notifications",
    source: () => ({ loadEmailSettings: async () => notImplemented("emails") })
  }
}

export const Accounts: Story = { parameters: accounts }

export const AccountOptions: Story = {
  parameters: accounts,
  play: async (context) => {
    await openMenu(context)
    await screen.findByRole("menuitem", { name: "Use another account" })
  }
}

export const ExpiredAccount: Story = { parameters: { ...accounts, signIn: isExpired } }

export const NoAccountYet: Story = { parameters: { ...accounts, signIn: isNotConnected } }

export const GitHubDidNotConnect: Story = {
  parameters: { url: "/settings?tab=accounts&connection=declined", signIn: isNotConnected }
}

export const AccountWithoutProjects: Story = {
  parameters: {
    ...accounts,
    source: () => ({
      listProjects: async () => [{ id: "contoso", name: "Contoso", canCreate: true, teams: [], projects: [] }]
    })
  }
}

export const Disconnecting: Story = { parameters: accounts, play: askToDisconnect }

export const NotDisconnected: Story = {
  parameters: {
    ...accounts,
    signIn: answering("DELETE", "/auth/connections/github.com", () =>
      refuse(503, "GitHub isn’t answering right now. Try again in a minute.")
    )
  },
  play: async (context) => {
    await disconnect(context)
    await screen.findByText(/^GitHub isn’t answering/)
  }
}

export const LoadingAccounts: Story = {
  parameters: {
    ...accounts,
    signIn: answering("GET", "/auth/account", neverAnswers),
    source: () => ({ listProjects: neverAnswers })
  }
}

export const AccountsUnavailable: Story = {
  parameters: { ...accounts, signIn: answering("GET", "/auth/account", () => Response.error()) }
}

export const OnlyGitHubSignIn: Story = {
  parameters: { ...accounts, signIn: answering("GET", "/auth/account", () => refuse(404, "There are no accounts.")) }
}

export const AccountsOnYourComputer: Story = { parameters: { ...accounts, signIn: withoutSignIn } }

export const Reviews: Story = { parameters: { url: "/settings?tab=reviews" } }

export const ManyRules: Story = { parameters: { url: "/settings?tab=reviews", isCrowded: true } }

export const LoadingReviews: Story = {
  parameters: { url: "/settings?tab=reviews", source: () => ({ loadReviewSettings: neverAnswers }) }
}

export const ReviewsNotAvailableYet: Story = {
  parameters: {
    url: "/settings?tab=reviews",
    source: () => ({ loadReviewSettings: async () => notImplemented("reviewRules") })
  }
}

export const Project: Story = { parameters: { url: "/settings?tab=project" } }

export const LongProjectName: Story = { parameters: { url: "/settings?tab=project", source: withLongNames } }

export const ManyModes: Story = { parameters: { url: "/settings?tab=project", source: withManyModes } }

export const WhoCanOpenTheProject: Story = {
  parameters: projectPage,
  play: async (context) => {
    await openAudience(context)
    await screen.findByRole("menuitemcheckbox", { name: "Design systems" })
  }
}

export const OpeningToEveryone: Story = {
  parameters: projectPage,
  play: async (context) => {
    await openAudience(context)
    await context.userEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Everyone at Contoso" }))
    await screen.findByRole("dialog", { name: "Open it to everyone at Contoso?" })
  }
}

export const NoGuests: Story = { parameters: withoutGuests }

export const InvitedGuest: Story = { parameters: withInvitedGuest }

export const ManyGuests: Story = { parameters: withManyGuests }

export const MenuOfAGuest: Story = {
  parameters: projectPage,
  play: async (context) => {
    await openGuestMenu(context)
    await screen.findByRole("menuitem", { name: "Make member" })
  }
}

export const RemovingAGuest: Story = {
  parameters: projectPage,
  play: chooseForGuest("Remove from Contoso design system")
}

export const InvitingAGuest: Story = { parameters: projectPage, play: openGuestDialog }

export const InvitingSomeoneFromTheOrganization: Story = {
  parameters: projectPage,
  play: async (context) => {
    await inviteGuest("lee@contoso.com")(context)
    await screen.findByText("People at Contoso can’t be guests.")
  }
}

export const InvitingBeforeTheOrganizationLoaded: Story = {
  parameters: { ...projectPage, source: () => ({ loadOrganization: neverAnswers }) },
  play: openGuestDialog
}

export const InvitingWithoutTheOrganization: Story = {
  parameters: { ...projectPage, source: () => ({ loadOrganization: failsToAnswer }) },
  play: async (context) => {
    await openGuestDialog(context)
    await screen.findByText("The organization’s domains didn’t load")
  }
}

export const InvitingNotAvailableYet: Story = {
  parameters: {
    ...projectPage,
    source: () => ({ loadOrganization: async () => notImplemented("organizationSettings") })
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Invite guest" }))
    await screen.findByRole("dialog", { name: "Inviting people isn’t available yet" })
  }
}

export const GuestNotInvited: Story = {
  parameters: { ...projectPage, source: () => ({ invitePeople: failsToAnswer }) },
  play: async (context) => {
    await inviteGuest("lee@fabrikam.com")(context)
    await screen.findByText("That didn’t work")
  }
}

export const LoadingGuests: Story = {
  parameters: { ...projectPage, source: () => ({ listOrganizationPeople: neverAnswers }) }
}

export const GuestsUnavailable: Story = {
  parameters: { ...projectPage, source: () => ({ listOrganizationPeople: failsToAnswer }) }
}

export const GuestsNotAvailableYet: Story = {
  parameters: {
    ...projectPage,
    source: () => ({ listOrganizationPeople: async () => notImplemented("organizationPeople") })
  }
}

export const RenamingTheProject: Story = {
  parameters: projectPage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Rename the project" }))
    await screen.findByRole("dialog", { name: "Rename the project" })
  }
}

export const DeletingTheProject: Story = {
  parameters: projectPage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Delete" }))
    await screen.findByRole("dialog", { name: "Delete Contoso design system?" })
  }
}

export const ProjectToLookAt: Story = {
  parameters: {
    ...projectPage,
    source: (demo: ReviewSource) => ({
      loadProjectDetails: async () => ({ ...(await demo.loadProjectDetails()), canChange: false }),
      listOrganizationPeople: async () => ({ ...(await demo.listOrganizationPeople()), canChange: false })
    })
  }
}

export const NoRunYet: Story = {
  parameters: {
    url: "/settings?tab=project",
    source: (demo: ReviewSource) => ({ loadProject: async () => ({ ...(await demo.loadProject()), modes: [] }) })
  }
}

export const LoadingProject: Story = {
  parameters: { url: "/settings?tab=project", source: () => ({ loadProject: neverAnswers }) }
}

export const ProjectUnavailable: Story = {
  parameters: { url: "/settings?tab=project", source: () => ({ loadProject: failsToAnswer }) }
}

export const Organization: Story = { parameters: organizationPage }

export const NoDomainYet: Story = { parameters: withOrganization(() => ({ domains: [] })) }

export const DomainNotFound: Story = {
  parameters: withOrganization(({ domains }) => ({
    domains: domains.map((domain) =>
      domain.state === "waiting"
        ? { ...domain, state: "notFound", checkedAt: new Date(Date.now() - CHECKED_MS_AGO).toISOString() }
        : domain
    )
  }))
}

export const SharedDomain: Story = {
  parameters: withOrganization(({ domains }) => ({
    domains: domains.map((domain) => ({ ...domain, isShared: domain.state === "verified" }))
  }))
}

export const OrganizationToLookAt: Story = { parameters: withOrganization(() => ({ canChange: false })) }

export const RenamingTheOrganization: Story = {
  parameters: organizationPage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Rename the organization" }))
    await screen.findByRole("dialog", { name: "Rename the organization" })
  }
}

export const AddingADomain: Story = { parameters: organizationPage, play: typeDomain("contoso-travel.com") }

export const AddressAnyoneCanHave: Story = {
  parameters: organizationPage,
  play: async (context) => {
    await typeDomain("gmail.com")(context)
    await context.userEvent.click(screen.getByRole("button", { name: "Next" }))
    await screen.findByText(/^Anyone can have a gmail.com address/)
  }
}

export const RecordToAdd: Story = {
  parameters: organizationPage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Show the record for contoso-air.com" }))
    await screen.findByText("Looking for the record. You can close this.")
  }
}

export const RecordFound: Story = {
  parameters: {
    ...organizationPage,
    source: (demo: ReviewSource) => ({
      // It is there by the time someone looks for it.
      async addDomain(name: string) {
        const domain = await demo.addDomain(name)
        await demo.checkDomain(name)

        return { ...domain, state: "verified", record: null }
      }
    })
  },
  play: async (context) => {
    await typeDomain("contoso-travel.com")(context)
    await context.userEvent.click(screen.getByRole("button", { name: "Next" }))
    await screen.findByRole("dialog", { name: "contoso-travel.com is verified" })
  }
}

export const RemovingADomain: Story = {
  parameters: organizationPage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "More for contoso.com" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Remove" }))
    await screen.findByRole("dialog", { name: "Remove contoso.com?" })
  }
}

export const LoadingOrganization: Story = {
  parameters: { ...organizationPage, source: () => ({ loadOrganization: neverAnswers }) }
}

export const OrganizationUnavailable: Story = {
  parameters: { ...organizationPage, source: () => ({ loadOrganization: failsToAnswer }) }
}

export const OrganizationNotAvailableYet: Story = {
  parameters: {
    ...organizationPage,
    source: () => ({ loadOrganization: async () => notImplemented("organizationSettings") })
  }
}
