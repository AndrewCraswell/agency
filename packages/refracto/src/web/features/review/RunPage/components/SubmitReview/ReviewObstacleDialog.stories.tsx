import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn, screen } from "storybook/test"
import { NotImplementedError } from "../../../../../../review/notImplemented.ts"
import { reviewRun } from "../../../../../testing/samples.ts"
import { decide } from "../../../../../testing/sources.ts"
import { useReview } from "../../../useReview.ts"
import { ReviewObstacleDialog } from "./ReviewObstacleDialog.tsx"
import type { ReviewObstacle } from "./useSendReview.ts"

interface HeldUpReviewProps {
  obstacle: ReviewObstacle
  /** Asks for changes instead of approving. */
  isRejecting?: boolean
}

function HeldUpReview({ obstacle, isRejecting = false }: HeldUpReviewProps) {
  const verdict = isRejecting ? "rejected" : "approved"
  const run = { ...reviewRun, changes: reviewRun.changes.map((change) => decide(change, () => verdict)) }

  return (
    <ReviewObstacleDialog
      run={run}
      review={useReview(run)}
      sending={{ isSending: false, problem: null, obstacle, send: fn(), sendAgain: fn(), keep: fn(), forget: fn() }}
      obstacle={obstacle}
    />
  )
}

const meta = {
  title: "Review/ReviewObstacleDialog",
  component: HeldUpReview
} satisfies Meta<typeof HeldUpReview>

export default meta

type Story = StoryObj<typeof meta>

const CANNOT_PUSH: ReviewObstacle = {
  kind: "cannotPush",
  message: "Only people who can push to contoso/web-ui can review its changes."
}

export const NotConnected: Story = {
  args: { obstacle: { kind: "notConnected", message: "Connect your GitHub account to review changes." } }
}

export const RequestingChanges: Story = { args: { ...NotConnected.args, isRejecting: true } }

export const Expired: Story = {
  args: {
    obstacle: { kind: "connectionExpired", message: "Your GitHub account isn’t connected any more. Connect it again." }
  }
}

export const Declined: Story = { args: { obstacle: { kind: "declined" } } }

export const NotAnswering: Story = { args: { obstacle: { kind: "unavailable" } } }

export const Sending: Story = { args: { obstacle: { kind: "sending" } } }

export const NotSent: Story = {
  args: {
    obstacle: {
      kind: "notSent",
      message: "GitHub isn’t answering right now. Try again in a minute. Your decisions are saved."
    }
  }
}

export const CannotPush: Story = {
  args: { obstacle: CANNOT_PUSH },
  play: async () => {
    await screen.findByText("Approved here", { exact: false })
  }
}

export const CannotPushWithoutNames: Story = {
  args: { obstacle: CANNOT_PUSH },
  parameters: {
    source: () => ({
      listApprovers: async () => {
        throw new NotImplementedError("approvers")
      }
    })
  }
}
