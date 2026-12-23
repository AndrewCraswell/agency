import type { Meta, StoryObj } from "@storybook/react-vite"
import { withSpace } from "../../../testing/withSpace.tsx"
import { GroupAvatar } from "./GroupAvatar.tsx"

const meta = {
  title: "Shared/GroupAvatar",
  component: GroupAvatar,
  decorators: [withSpace({})]
} satisfies Meta<typeof GroupAvatar>

export default meta

type Story = StoryObj<typeof meta>

export const Group: Story = {}
