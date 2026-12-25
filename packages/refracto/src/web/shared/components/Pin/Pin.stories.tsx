import type { Meta, StoryObj } from "@storybook/react-vite"
import { sampleConversation } from "../../../testing/samples.ts"
import { withSpace } from "../../../testing/withSpace.tsx"
import { Pin } from "./Pin.tsx"

const open = sampleConversation("t1")
const plain = { ...open, isBlocking: false, isUnread: false, messages: open.messages.slice(0, 1) }

const meta = {
  title: "Shared/Pin",
  component: Pin,
  args: { conversations: [plain] },
  decorators: [withSpace({ padding: 40 })]
} satisfies Meta<typeof Pin>

export default meta

type Story = StoryObj<typeof meta>

export const OneComment: Story = {}
export const Unread: Story = { args: { conversations: [{ ...open, isBlocking: false, isUnread: true }] } }
export const Blocking: Story = { args: { conversations: [{ ...plain, isBlocking: true }] } }

export const Resolved: Story = {
  args: {
    conversations: [{ ...plain, resolved: { by: plain.messages[0]!.author, resolvedAt: plain.messages[0]!.createdAt } }]
  }
}

export const PartMissing: Story = { args: { conversations: [{ ...plain, isPartMissing: true }] } }
export const Open: Story = { args: { isOpen: true } }
export const Turned: Story = { args: { isTurned: true } }
export const Several: Story = { args: { conversations: [open, { ...plain, id: "t0" }, { ...plain, id: "t2" }] } }
export const Writing: Story = { args: { conversations: [], writer: plain.messages[0]!.author.name, isOpen: true } }
