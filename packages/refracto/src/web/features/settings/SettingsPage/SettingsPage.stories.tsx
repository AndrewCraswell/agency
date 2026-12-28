import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import { ADA_ACCOUNT, createDemoSignIn, refuse } from "../../../../../demo/demoSignIn.ts"
import type { CompanyDetails } from "../../../../review/model.ts"
import { notImplemented } from "../../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { withoutSignIn, type SignInAnswers } from "../../../../review/withoutSignIn.ts"
import { failsToAnswer, neverAnswers, withManyModes } from "../../../testing/sources.ts"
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

const companyPage = { url: "/settings?tab=company" }

/** The demo's company, with something else about it. */
const withCompany = (change: (company: CompanyDetails) => Partial<CompanyDetails>) => ({
  ...companyPage,
  source: (demo: ReviewSource) => ({
    async loadCompany() {
      const company = await demo.loadCompany()

      return { ...company, ...change(company) }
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
      loadProjectDetails: async () => ({ ...(await demo.loadProjectDetails()), canChange: false })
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

export const Company: Story = { parameters: companyPage }

export const NoDomainYet: Story = { parameters: withCompany(() => ({ domains: [] })) }

export const DomainNotFound: Story = {
  parameters: withCompany(({ domains }) => ({
    domains: domains.map((domain) =>
      domain.state === "waiting"
        ? { ...domain, state: "notFound", checkedAt: new Date(Date.now() - CHECKED_MS_AGO).toISOString() }
        : domain
    )
  }))
}

export const SharedDomain: Story = {
  parameters: withCompany(({ domains }) => ({
    domains: domains.map((domain) => ({ ...domain, isShared: domain.state === "verified" }))
  }))
}

export const CompanyToLookAt: Story = { parameters: withCompany(() => ({ canChange: false })) }

export const RenamingTheCompany: Story = {
  parameters: companyPage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Rename the company" }))
    await screen.findByRole("dialog", { name: "Rename the company" })
  }
}

export const AddingADomain: Story = { parameters: companyPage, play: typeDomain("contoso-travel.com") }

export const AddressAnyoneCanHave: Story = {
  parameters: companyPage,
  play: async (context) => {
    await typeDomain("gmail.com")(context)
    await context.userEvent.click(screen.getByRole("button", { name: "Next" }))
    await screen.findByText(/^Anyone can have a gmail.com address/)
  }
}

export const RecordToAdd: Story = {
  parameters: companyPage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Show the record for contoso-air.com" }))
    await screen.findByText("Looking for the record. You can close this.")
  }
}

export const RecordFound: Story = {
  parameters: {
    ...companyPage,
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
  parameters: companyPage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "More for contoso.com" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Remove" }))
    await screen.findByRole("dialog", { name: "Remove contoso.com?" })
  }
}

export const LoadingCompany: Story = {
  parameters: { ...companyPage, source: () => ({ loadCompany: neverAnswers }) }
}

export const CompanyUnavailable: Story = {
  parameters: { ...companyPage, source: () => ({ loadCompany: failsToAnswer }) }
}

export const CompanyNotAvailableYet: Story = {
  parameters: { ...companyPage, source: () => ({ loadCompany: async () => notImplemented("companySettings") }) }
}
