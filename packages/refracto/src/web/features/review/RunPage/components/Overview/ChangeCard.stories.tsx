import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import type { Change, RunDetails } from "../../../../../../review/model.ts"
import type { ReviewGroupId } from "../../../../../shared/state/review.ts"
import { reviewRun, sampleChange, wideRun } from "../../../../../testing/samples.ts"
import { withSpace } from "../../../../../testing/withSpace.tsx"
import { useReview } from "../../../useReview.ts"
import { ChangeCard } from "./ChangeCard.tsx"

interface OneCardProps {
  run: RunDetails
  change: Change
  group: ReviewGroupId
  isSelected: boolean
}

/** The review comes from a hook, as on the page that owns the card. */
function OneCard({ run, change, group, isSelected }: OneCardProps) {
  return (
    <ChangeCard
      change={change}
      group={group}
      review={useReview(run)}
      selection={{ isSelected, onSelect: fn() }}
      isSelecting={isSelected}
      onOpen={fn()}
    />
  )
}

const meta = {
  title: "Review/ChangeCard",
  component: OneCard,
  args: { run: reviewRun, group: "change", isSelected: false },
  decorators: [withSpace({ width: 400 })]
} satisfies Meta<typeof OneCard>

export default meta

type Story = StoryObj<typeof meta>

export const Changed: Story = { args: { change: sampleChange("button--primary") } }

export const Selected: Story = { args: { change: sampleChange("button--primary"), isSelected: true } }

export const FailedTest: Story = { args: { change: sampleChange("dialog--default"), group: "attention" } }

export const NewIssues: Story = { args: { change: sampleChange("button--form"), group: "attention" } }

export const Approved: Story = {
  args: { change: { ...sampleChange("card--elevated"), verdict: "approved" }, group: "done" }
}

export const ManyScreenshots: Story = {
  args: { run: wideRun, change: wideRun.changes[0]! },
  decorators: [withSpace({ width: 620 })]
}

export const LongNames: Story = {
  args: {
    change: {
      ...sampleChange("button--primary"),
      title: "NavigationDrawerCollapsibleSection",
      subtitle: "with nested items, a badge, and a very long translated label"
    }
  }
}
