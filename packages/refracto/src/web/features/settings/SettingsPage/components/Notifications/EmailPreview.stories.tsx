import type { Meta, StoryObj } from "@storybook/react-vite"
import type { EmailSettings } from "../../../../../../review/model.ts"
import { withSpace } from "../../../../../testing/withSpace.tsx"
import { EmailPreview } from "./EmailPreview.tsx"
import { emailTopics } from "./emailTopics.ts"

const everything: EmailSettings = { topics: emailTopics.map(({ topic }) => topic), pace: "now" }

const meta = {
  title: "Settings/EmailPreview",
  component: EmailPreview,
  args: { settings: everything, topic: "mention" },
  decorators: [withSpace({ width: 560 })]
} satisfies Meta<typeof EmailPreview>

export default meta

type Story = StoryObj<typeof meta>

export const Mention: Story = {}

export const Reply: Story = { args: { topic: "reply" } }

export const Review: Story = { args: { topic: "review" } }

export const Outcome: Story = { args: { topic: "outcome" } }

export const Resolved: Story = { args: { topic: "resolved" } }

export const TurnedOff: Story = { args: { settings: { ...everything, topics: ["review"] } } }

export const OnceAnHour: Story = { args: { settings: { ...everything, pace: "hourly" } } }

export const OnceADay: Story = { args: { settings: { topics: ["mention", "review", "outcome"], pace: "daily" } } }

export const NoEmail: Story = { args: { settings: { ...everything, topics: [] } } }

export const Narrow: Story = { decorators: [withSpace({ width: 340 })] }
