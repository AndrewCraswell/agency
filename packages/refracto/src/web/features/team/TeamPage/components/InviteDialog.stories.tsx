import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import { notImplemented } from "../../../../../review/notImplemented.ts"
import { failsToAnswer, neverAnswers } from "../../../../testing/sources.ts"
import { withSpace } from "../../../../testing/withSpace.tsx"
import { InviteDialog } from "./InviteDialog.tsx"

const meta = {
  title: "Team/InviteDialog",
  component: InviteDialog,
  decorators: [withSpace({})]
} satisfies Meta<typeof InviteDialog>

export default meta

type Story = StoryObj<typeof meta>

/** Opens the dialog, and types an address into it. */
const inviting =
  (address: string): Story["play"] =>
  async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Invite people" }))
    await userEvent.type(await screen.findByRole("combobox", { name: "Email addresses" }), `${address} `)
  }

export const Open: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Invite people" }))
    await screen.findByRole("combobox", { name: "Teams" })
  }
}

export const Colleague: Story = { play: inviting("lee@contoso.com") }

export const Outsider: Story = {
  play: async (context) => {
    await inviting("sam@fabrikam.org")?.(context)
    await screen.findByRole("combobox", { name: "Project" })
  }
}

export const NoAddress: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Invite people" }))
    await userEvent.click(await screen.findByRole("button", { name: "Send invitation" }))
    await screen.findByText("Enter an email address")
  }
}

export const NoProject: Story = {
  play: async (context) => {
    await inviting("sam@fabrikam.org")?.(context)
    await screen.findByRole("combobox", { name: "Project" })
    await context.userEvent.click(screen.getByRole("button", { name: "Send invitation" }))
    await screen.findByText("Choose a project", { selector: "[role=alert]" })
  }
}

export const NotAnAddress: Story = {
  play: async (context) => {
    await inviting("kat lee@contoso.com")?.(context)
    await context.userEvent.click(screen.getByRole("button", { name: "Send invitation" }))
    await screen.findByText("Enter an email address")
  }
}

export const OutsiderWithoutProjects: Story = {
  parameters: { source: () => ({ listOrganizationProjects: async () => [] }) },
  play: async (context) => {
    await inviting("sam@fabrikam.org")?.(context)
    await screen.findByRole("combobox", { name: "Can open" })
  }
}

export const LoadingChoices: Story = {
  parameters: { source: () => ({ listOrganizationProjects: neverAnswers }) },
  play: inviting("sam@fabrikam.org")
}

export const ChoicesUnavailable: Story = {
  parameters: { source: () => ({ listOrganizationProjects: failsToAnswer }) },
  play: async (context) => {
    await inviting("sam@fabrikam.org")?.(context)
    await screen.findByRole("button", { name: "Try again" })
  }
}

export const NotAvailableYet: Story = {
  parameters: { source: () => ({ loadOrganization: async () => notImplemented("organizationSettings") }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Invite people" }))
    await screen.findByText("Inviting people isn’t available yet")
  }
}

export const AlreadyThere: Story = {
  play: async (context) => {
    await inviting("kat@contoso.com")?.(context)
    await screen.findByText("kat@contoso.com is on the list already.")
  }
}

export const ColleagueAndOutsider: Story = {
  play: async (context) => {
    await inviting("lee@contoso.com sam@fabrikam.org")?.(context)
    await screen.findByText("Invite people from outside Contoso on their own.")
  }
}

export const NotSent: Story = {
  parameters: { source: () => ({ invitePeople: failsToAnswer }) },
  play: async (context) => {
    await inviting("lee@contoso.com")?.(context)
    await context.userEvent.click(screen.getByRole("button", { name: "Send invitation" }))
    await screen.findByText("That didn’t work")
  }
}
