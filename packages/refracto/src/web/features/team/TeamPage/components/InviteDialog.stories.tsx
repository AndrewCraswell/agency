import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import { failsToAnswer } from "../../../../testing/sources.ts"
import { withSpace } from "../../../../testing/withSpace.tsx"
import { InviteDialog } from "./InviteDialog.tsx"

const meta = {
  title: "Team/InviteDialog",
  component: InviteDialog,
  decorators: [withSpace({})]
} satisfies Meta<typeof InviteDialog>

export default meta

type Story = StoryObj<typeof meta>

export const Open: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Invite people" }))
    await screen.findByRole("dialog")
  }
}

export const NoAddress: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Invite people" }))
    await userEvent.click(await screen.findByRole("button", { name: "Send invitation" }))
    await screen.findByText("Enter an email address")
  }
}

export const NotSent: Story = {
  parameters: { source: () => ({ invite: failsToAnswer }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Invite people" }))
    await userEvent.type(await screen.findByRole("textbox", { name: "Email" }), "ada@example.com")
    await userEvent.click(screen.getByRole("button", { name: "Send invitation" }))
    await screen.findByText("That didn’t work")
  }
}
