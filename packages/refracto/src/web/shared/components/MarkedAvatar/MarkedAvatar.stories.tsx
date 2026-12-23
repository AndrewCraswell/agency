import type { Meta, StoryObj } from "@storybook/react-vite"
import { withSpace } from "../../../testing/withSpace.tsx"
import { MarkedAvatar } from "./MarkedAvatar.tsx"

const meta = {
  title: "Shared/MarkedAvatar",
  component: MarkedAvatar,
  args: { name: "Kat Larsson" },
  decorators: [withSpace({ display: "flex" })]
} satisfies Meta<typeof MarkedAvatar>

export default meta

type Story = StoryObj<typeof meta>

export const Plain: Story = {}

export const Approved: Story = { args: { mark: "approved" } }

export const Rejected: Story = { args: { mark: "rejected" } }

export const Blocking: Story = { args: { mark: "blocking" } }

export const LargeAnswer: Story = { args: { mark: "approved", size: 32 } }

export const NotAnsweredYet: Story = { args: { isQuiet: true } }

export const Mention: Story = { args: { mark: "mention", size: 36 } }

export const Reply: Story = { args: { mark: "reply", size: 36 } }

export const Review: Story = { args: { mark: "review", size: 36 } }

export const Resolved: Story = { args: { mark: "resolved", size: 36 } }
