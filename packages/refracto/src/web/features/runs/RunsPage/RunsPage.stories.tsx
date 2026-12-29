import type { Meta, StoryObj } from "@storybook/react-vite"
import { demoLastSteps } from "../../../../../demo/demoLastSteps.ts"
import {
  failsToAnswer,
  neverAnswers,
  withClosedPullRequest,
  withLongTitles,
  withManyWaiting,
  withNothingWaiting
} from "../../../testing/sources.ts"
import { RunsPage } from "./RunsPage.tsx"

const meta = {
  title: "Pages/Runs",
  component: RunsPage,
  parameters: { url: "/runs" }
} satisfies Meta<typeof RunsPage>

export default meta

type Story = StoryObj<typeof meta>

export const ReviewsWaiting: Story = {}

export const LongTitles: Story = { parameters: { source: withLongTitles } }

export const ManyWaiting: Story = { parameters: { source: withManyWaiting } }

export const ManyWaitingExpanded: Story = {
  parameters: { url: "/runs?waiting=all", source: withManyWaiting }
}

export const OldestFirst: Story = {
  parameters: { url: "/runs?waiting=all&order=oldest", isCrowded: true }
}

/** Someone merged the pull request of a run that still waited. */
export const PullRequestClosed: Story = { parameters: { source: withClosedPullRequest } }

export const NothingWaiting: Story = { parameters: { source: withNothingWaiting } }

export const NothingMatches: Story = { parameters: { url: "/runs?filter=navigation%20bar" } }

/** Someone approved the first pictures, but nothing makes the check count yet. */
export const BlocksNothing: Story = {
  parameters: {
    source: () => ({ loadLastSteps: async () => demoLastSteps(new Date().toISOString()) })
  }
}

export const NoRunsYet: Story = { parameters: { source: () => ({ listRuns: async () => [] }) } }

export const Loading: Story = { parameters: { source: () => ({ listRuns: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ listRuns: failsToAnswer }) } }
