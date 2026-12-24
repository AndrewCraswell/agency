import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { sampleChange } from "../../../../../../testing/samples.ts"
import { withSpace } from "../../../../../../testing/withSpace.tsx"
import { NewIssueCard } from "./NewIssueCard.tsx"

const [issue] = sampleChange("button--form").issues

const meta = {
  title: "Review/NewIssueCard",
  component: NewIssueCard,
  args: { issue: issue!, isActive: false, onSelect: fn(), onIgnore: fn() },
  decorators: [withSpace({ width: 336 })]
} satisfies Meta<typeof NewIssueCard>

export default meta

type Story = StoryObj<typeof meta>

export const CanBeAccepted: Story = {}

export const PointedAt: Story = { args: { isActive: true } }

export const HasToBeFixed: Story = { args: { issue: { ...issue!, canAccept: false }, onIgnore: undefined } }
