import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { crowdedRun, reviewRun, sampleConversation, wideRun } from "../../../../../testing/samples.ts"
import { failsToAnswer } from "../../../../../testing/sources.ts"
import { useReview } from "../../../useReview.ts"
import { SubmitReviewDialog } from "./SubmitReviewDialog.tsx"

interface SubmittedRunProps {
  run: RunDetails
}

/** The review comes from a hook, as on the page that owns the dialog. */
function SubmittedRun({ run }: SubmittedRunProps) {
  return <SubmitReviewDialog isOpen run={run} review={useReview(run)} onOpenChange={fn()} />
}

const meta = {
  title: "Review/SubmitReviewDialog",
  component: SubmittedRun
} satisfies Meta<typeof SubmittedRun>

export default meta

type Story = StoryObj<typeof meta>

function decide(verdictOf: (change: Change, index: number) => Verdict, run = reviewRun): RunDetails {
  return { ...run, changes: run.changes.map((change, index) => ({ ...change, verdict: verdictOf(change, index) })) }
}

const noComments = { source: () => ({ listConversations: async () => [] }) }

export const Approving: Story = { args: { run: decide(() => "approved") }, parameters: noComments }

export const ApprovingWhileOthersWait: Story = {
  args: { run: decide(() => "approved", wideRun) },
  parameters: noComments
}

export const ApprovingManyStories: Story = {
  args: { run: decide(() => "approved", crowdedRun) },
  parameters: noComments
}

export const HeldByAComment: Story = {
  args: { run: decide(() => "approved") },
  parameters: { source: () => ({ listConversations: async () => [sampleConversation("t3")] }) }
}

export const HeldBySeveralComments: Story = {
  args: { run: decide(() => "approved") },
  parameters: {
    source: () => ({
      listConversations: async () => [sampleConversation("t3"), { ...sampleConversation("t2"), isBlocking: true }]
    })
  }
}

export const CommentsUnavailable: Story = {
  args: { run: decide(() => "approved") },
  parameters: { source: () => ({ listConversations: failsToAnswer }) }
}

export const RequestingChanges: Story = {
  args: { run: decide((_, index) => (index < 2 ? "rejected" : "approved")) }
}
