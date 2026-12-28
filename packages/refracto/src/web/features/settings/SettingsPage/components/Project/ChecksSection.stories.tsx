import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen, type UserEventObject } from "storybook/test"
import type { ProjectChecks } from "../../../../../../review/model.ts"
import { notImplemented } from "../../../../../../review/notImplemented.ts"
import { ReviewRefusedError } from "../../../../../../review/reviewRefused.ts"
import type { ReviewSource } from "../../../../../../review/source.ts"
import { neverAnswers } from "../../../../../testing/sources.ts"
import { withSpace } from "../../../../../testing/withSpace.tsx"
import { ChecksSection } from "./ChecksSection.tsx"

const PULL_REQUEST = {
  title: "Change the Refracto settings of Contoso design system",
  number: 128_995,
  url: "https://github.com/contoso/web-ui/pull/128995"
}

const meta = {
  title: "Settings/ChecksSection",
  component: ChecksSection,
  decorators: [withSpace({})]
} satisfies Meta<typeof ChecksSection>

export default meta

type Story = StoryObj<typeof meta>

async function choose(userEvent: UserEventObject, label: string, option: string) {
  await userEvent.click(await screen.findByRole("combobox", { name: label }))
  await userEvent.click(await screen.findByRole("option", { name: option }))
}

async function changeLimit(userEvent: UserEventObject) {
  await choose(userEvent, "Ignore changes smaller than", "0.05%")
  await screen.findByText("Now 0.10%")
}

/** The demo, with something else about its settings. */
const withChecks = (change: Partial<ProjectChecks>) => ({
  source: (demo: ReviewSource): Partial<ReviewSource> => ({
    loadChecks: async () => ({ ...(await demo.loadChecks()), ...change })
  })
})

const withProposal = withChecks({
  proposal: {
    settings: { ignoreBelowPercent: 0.05, flakyAfterRuns: 5, blocksNewIssues: true },
    pullRequest: PULL_REQUEST
  }
})

/** Changes a setting, opens the pull request, and waits for what the app says then. */
const openWith = (openChecksPullRequest: ReviewSource["openChecksPullRequest"], text: string): Story => ({
  parameters: { source: () => ({ openChecksPullRequest }) },
  play: async ({ userEvent }) => {
    await changeLimit(userEvent)
    await userEvent.click(screen.getByRole("button", { name: "Open pull request" }))
    await screen.findByText(text)
  }
})

/** Shows what the app says when the settings don't load. */
const failingWith = (load: ReviewSource["loadChecks"]): Story => ({
  parameters: { source: () => ({ loadChecks: load }) }
})

export const Unchanged: Story = {}

export const Changed: Story = {
  play: async ({ userEvent }) => {
    await changeLimit(userEvent)
    await choose(userEvent, "Call a story flaky after", "5 of 50 runs")
    await userEvent.click(screen.getByRole("switch", { name: "Block new accessibility issues" }))
    await screen.findByText("Now on")
  }
}

export const Opening: Story = openWith(neverAnswers, "Opening pull request")

export const WaitsForPullRequest: Story = { parameters: withProposal }

export const MoreChanges: Story = {
  parameters: withProposal,
  play: async ({ userEvent }) => {
    await choose(userEvent, "Ignore changes smaller than", "0.50%")
    await screen.findByRole("button", { name: "Update pull request" })
  }
}

export const NoNewBranches: Story = openWith(
  async () => ({ kind: "branchRefused" }),
  "contoso/web-ui doesn’t let Refracto add a branch."
)

export const NeedsAdmin: Story = openWith(
  async () => ({ kind: "notAllowed", settingsUrl: "https://github.com/settings/installations/1" }),
  "A GitHub admin of contoso has to allow this first."
)

export const GithubIsSilent: Story = openWith(async () => {
  throw new Error("GitHub isn’t answering right now. Try again in a minute.")
}, "GitHub isn’t answering. Try again in a minute.")

export const NotAvailableYet: Story = openWith(
  async () => notImplemented("projectSettings"),
  "Changing project settings here isn’t available yet"
)

export const CannotPush: Story = {
  parameters: withChecks({ refusal: "On GitHub, you can look at contoso/web-ui but not push to it." })
}

export const NotConnected: Story = failingWith(async () => {
  throw new ReviewRefusedError("notConnected", "Connect your GitHub account to see and change these settings.")
})

export const Unavailable: Story = failingWith(async () => {
  throw new Error("GitHub isn’t answering right now. Try again in a minute.")
})

export const Loading: Story = failingWith(neverAnswers)
