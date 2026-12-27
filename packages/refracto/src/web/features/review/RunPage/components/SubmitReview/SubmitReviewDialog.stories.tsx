import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"
import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { crowdedRun, reviewRun, sampleConversation, wideRun } from "../../../../../testing/samples.ts"
import { decide, failsToAnswer } from "../../../../../testing/sources.ts"
import { useReview } from "../../../useReview.ts"
import { SubmitReviewDialog } from "./SubmitReviewDialog.tsx"
import { useSendReview } from "./useSendReview.ts"

interface SubmittedRunProps {
  run: RunDetails
}

/** The review comes from a hook, as on the page that owns the dialog. */
function SubmittedRun({ run }: SubmittedRunProps) {
  const review = useReview(run)

  return (
    <SubmitReviewDialog isOpen run={run} review={review} sending={useSendReview(run, review)} onOpenChange={fn()} />
  )
}

const meta = {
  title: "Review/SubmitReviewDialog",
  component: SubmittedRun
} satisfies Meta<typeof SubmittedRun>

export default meta

type Story = StoryObj<typeof meta>

function decideAll(verdictOf: (change: Change, index: number) => Verdict, run = reviewRun): RunDetails {
  return { ...run, changes: run.changes.map((change, index) => decide(change, () => verdictOf(change, index))) }
}

const noComments = { source: () => ({ listConversations: async () => [] }) }

export const Approving: Story = { args: { run: decideAll(() => "approved") }, parameters: noComments }

export const ApprovingWhileOthersWait: Story = {
  args: { run: decideAll(() => "approved", wideRun) },
  parameters: noComments
}

export const ApprovingManyStories: Story = {
  args: { run: decideAll(() => "approved", crowdedRun) },
  parameters: noComments
}

export const HeldByAComment: Story = {
  args: { run: decideAll(() => "approved") },
  parameters: { source: () => ({ listConversations: async () => [sampleConversation("t3")] }) }
}

export const HeldBySeveralComments: Story = {
  args: { run: decideAll(() => "approved") },
  parameters: {
    source: () => ({
      listConversations: async () => [sampleConversation("t3"), { ...sampleConversation("t2"), isBlocking: true }]
    })
  }
}

export const CommentsUnavailable: Story = {
  args: { run: decideAll(() => "approved") },
  parameters: { source: () => ({ listConversations: failsToAnswer }) }
}

export const RequestingChanges: Story = {
  args: { run: decideAll((_, index) => (index < 2 ? "rejected" : "approved")) }
}

export const NoteMissing: Story = {
  args: RequestingChanges.args,
  play: async ({ userEvent }) => {
    await userEvent.click(await screen.findByRole("button", { name: "Request changes" }))
    await screen.findByText("Add a short note")
  }
}

export const NotSent: Story = {
  args: Approving.args,
  parameters: { source: () => ({ listConversations: async () => [], submitReview: failsToAnswer }) },
  play: async ({ userEvent }) => {
    const button = await screen.findByRole("button", { name: "Approve run" })
    // The comments have to load first, because one of them could block the approval.
    await waitFor(() => expect(button).not.toHaveAttribute("aria-disabled", "true"))
    await userEvent.click(button)
    await screen.findByText("Your review wasn’t sent.")
  }
}
