import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import { CHECK, demoLastSteps, MERGED } from "../../../../../demo/demoLastSteps.ts"
import type { LastSteps } from "../../../../review/model.ts"
import { ReviewRefusedError } from "../../../../review/reviewRefused.ts"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { LastStepsPage } from "./LastStepsPage.tsx"

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

const ago = (ms: number) => new Date(Date.now() - ms).toISOString()

const withSteps = (change: Partial<LastSteps> = {}) => ({
  source: () => ({ loadLastSteps: async () => ({ ...demoLastSteps(ago(MINUTE_MS)), ...change }) })
})

/** Someone else approved and merged, days before. */
const merged = {
  ...MERGED,
  approval: { by: "Ada Kowalski", isMe: true, at: ago(2 * DAY_MS) },
  merge: { by: "Mona Kane", at: ago(DAY_MS) }
}

const meta = {
  title: "Pages/Last steps",
  component: LastStepsPage,
  parameters: { url: "/runs/last-steps", ...withSteps() }
} satisfies Meta<typeof LastStepsPage>

export default meta

type Story = StoryObj<typeof meta>

export const JustApproved: Story = {}

export const Merged: Story = {
  parameters: withSteps({
    ...merged,
    audience: { organization: "Contoso", isOpenToEveryone: true, domain: "contoso.com" }
  })
}

/** What Refracto can't find out yet: the number of the pull request, and who merged it. */
export const WithoutPullRequest: Story = { parameters: withSteps({ pullRequest: null }) }

export const MergedWithoutPullRequest: Story = {
  parameters: withSteps({ ...merged, pullRequest: null, merge: null, approval: { by: null, isMe: false, at: null } })
}

export const OnlyForTeams: Story = {
  parameters: withSteps({ audience: { organization: "Contoso", isOpenToEveryone: false, domain: null } })
}

export const AskingAnAdministrator: Story = {
  parameters: withSteps({ ...merged, canRequireChecks: false }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Ask an administrator" }))
    await screen.findByRole("dialog", { name: "Ask an administrator" })
  }
}

export const AllDone: Story = { parameters: withSteps({ ...merged, requiredChecks: [CHECK] }) }

export const NoOtherStorybook: Story = {
  parameters: {
    source: () => ({ ...withSteps().source(), findStorybooks: async () => [] })
  }
}

export const Loading: Story = { parameters: { source: () => ({ loadLastSteps: neverAnswers }) } }

export const NotLoaded: Story = { parameters: { source: () => ({ loadLastSteps: failsToAnswer }) } }

export const GitHubNotConnected: Story = {
  parameters: {
    source: () => ({
      loadLastSteps: async () => {
        throw new ReviewRefusedError("notConnected", "Connect your GitHub account to review changes.")
      }
    })
  }
}
