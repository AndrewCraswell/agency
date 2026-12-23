import type { Meta, StoryObj } from "@storybook/react-vite"
import { failsToAnswer, neverAnswers, withNothingUnread } from "../../../testing/sources.ts"
import { InboxPage } from "./InboxPage.tsx"

const meta = {
  title: "Pages/Inbox",
  component: InboxPage,
  parameters: { url: "/inbox/i1" }
} satisfies Meta<typeof InboxPage>

export default meta

type Story = StoryObj<typeof meta>

export const Mention: Story = {}

export const Reply: Story = { parameters: { url: "/inbox/i3" } }

export const Review: Story = { parameters: { url: "/inbox/i5" } }

export const FinishedReview: Story = { parameters: { url: "/inbox/i6" } }

export const Resolved: Story = { parameters: { url: "/inbox/i7" } }

export const NothingChosen: Story = { parameters: { url: "/inbox" } }

export const MessageGone: Story = { parameters: { url: "/inbox/nowhere" } }

export const OnlyReviews: Story = { parameters: { url: "/inbox?show=reviews" } }

export const NothingUnread: Story = { parameters: { url: "/inbox?show=unread", source: withNothingUnread } }

export const Crowded: Story = { parameters: { url: "/inbox", isCrowded: true } }

export const Empty: Story = { parameters: { url: "/inbox", source: () => ({ listNotices: async () => [] }) } }

export const Loading: Story = { parameters: { url: "/inbox", source: () => ({ listNotices: neverAnswers }) } }

export const LoadingAConversation: Story = {
  parameters: { source: () => ({ listConversations: neverAnswers, loadRun: neverAnswers }) }
}

export const Unavailable: Story = { parameters: { url: "/inbox", source: () => ({ listNotices: failsToAnswer }) } }

export const ConversationUnavailable: Story = {
  parameters: { source: () => ({ listConversations: failsToAnswer, loadRun: failsToAnswer }) }
}
