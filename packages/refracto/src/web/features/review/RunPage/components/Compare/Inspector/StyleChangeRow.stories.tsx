import type { Meta, StoryObj } from "@storybook/react-vite"
import { withSpace } from "../../../../../../testing/withSpace.tsx"
import { StyleChangeRow } from "./StyleChangeRow.tsx"

const meta = {
  title: "Review/StyleChangeRow",
  component: StyleChangeRow,
  decorators: [withSpace({ width: 336 })]
} satisfies Meta<typeof StyleChangeRow>

export default meta

type Story = StoryObj<typeof meta>

export const Size: Story = {
  args: { style: { property: "Corner radius", from: "2px", to: "4px", part: null } }
}

export const Color: Story = {
  args: { style: { property: "Fill color", from: "#0f6cbd", to: "#115ea3", part: "Icon" } }
}

export const Added: Story = {
  args: { style: { property: "Focus outline", from: "none", to: "2px solid", part: null } }
}
