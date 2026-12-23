import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn, screen } from "storybook/test"
import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { reviewRun } from "../../../../../testing/samples.ts"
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

function decide(verdictOf: (change: Change, index: number) => Verdict): RunDetails {
  return {
    ...reviewRun,
    changes: reviewRun.changes.map((change, index) => ({ ...change, verdict: verdictOf(change, index) }))
  }
}

export const Approving: Story = { args: { run: decide(() => "approved") } }

export const RequestingChanges: Story = {
  args: { run: decide((_, index) => (index < 2 ? "rejected" : "approved")) }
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
  parameters: { source: () => ({ submitReview: failsToAnswer }) },
  play: async ({ userEvent }) => {
    await userEvent.click(await screen.findByRole("button", { name: "Approve run" }))
    await screen.findByText("Your review wasn’t sent.")
  }
}
