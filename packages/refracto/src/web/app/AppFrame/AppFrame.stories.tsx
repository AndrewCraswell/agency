import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import { AppFrame } from "./AppFrame.tsx"

const meta = {
  title: "App/AppFrame",
  component: AppFrame,
  parameters: { url: "/library" }
} satisfies Meta<typeof AppFrame>

export default meta

type Story = StoryObj<typeof meta>

export const LibraryOpen: Story = {}

export const Searching: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("combobox", { name: "Search" }), "but")
    await screen.findByRole("option", { name: "Button primary" })
  }
}

export const Shortcuts: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Keyboard shortcuts" }))
    await screen.findByRole("dialog")
  }
}

export const NothingFound: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("combobox", { name: "Search" }), "navigation bar")
    await screen.findByRole("option", { name: "Nothing matches" })
  }
}
