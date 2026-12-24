import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { sampleChange } from "../../../../../../testing/samples.ts"
import { withSpace } from "../../../../../../testing/withSpace.tsx"
import { NewIssueCard } from "./NewIssueCard.tsx"

const [issue] = sampleChange("button--form").issues

const meta = {
  title: "Review/NewIssueCard",
  component: NewIssueCard,
  args: { issue: issue!, isActive: true, onSelect: fn(), onIgnore: fn() },
  decorators: [withSpace({ width: 336 })]
} satisfies Meta<typeof NewIssueCard>

export default meta

type Story = StoryObj<typeof meta>

export const Open: Story = {}

export const Closed: Story = { args: { isActive: false } }

export const HasToBeFixed: Story = { args: { issue: { ...issue!, canAccept: false }, onIgnore: undefined } }

export const CheckFailed: Story = {
  args: {
    issue: {
      ...issue!,
      title: "The accessibility check didn’t finish",
      rule: "axe-core",
      level: "Serious",
      element: null,
      standard: null,
      helpUrl: null,
      advice: "Axe took longer than 30 seconds.\nRun Refracto again.",
      canAccept: false
    },
    onIgnore: undefined
  }
}
