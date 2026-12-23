import type { Meta, StoryObj } from "@storybook/react-vite"
import { fn } from "storybook/test"
import { withSpace } from "../../../testing/withSpace.tsx"
import { EmojiPicker } from "./EmojiPicker.tsx"

const meta = {
  title: "Shared/EmojiPicker",
  component: EmojiPicker,
  args: { onPick: fn() },
  decorators: [withSpace({ width: 320 })]
} satisfies Meta<typeof EmojiPicker>

export default meta

type Story = StoryObj<typeof meta>

export const OftenUsed: Story = {}

export const AlreadyChosen: Story = { args: { chosen: ["👍"] } }

export const All: Story = { args: { startsWithAll: true } }

export const Found: Story = {
  args: { startsWithAll: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("searchbox", { name: "Find an emoji" }), "party")
  }
}

export const NothingFound: Story = {
  args: { startsWithAll: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("searchbox", { name: "Find an emoji" }), "spreadsheet")
  }
}
