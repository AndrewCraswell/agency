import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import type { OrganizationTeamDetails } from "../../../../review/model.ts"
import { notImplemented } from "../../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { OneTeamPage } from "./OneTeamPage.tsx"

const meta = {
  title: "Pages/One team",
  component: OneTeamPage,
  parameters: { url: "/team/booking" }
} satisfies Meta<typeof OneTeamPage>

export default meta

type Story = StoryObj<typeof meta>

type Play = NonNullable<Story["play"]>

/** The demo's team, with something about it changed. */
const withTeam = (change: (team: OrganizationTeamDetails) => Partial<OrganizationTeamDetails>) => ({
  source: (demo: ReviewSource): Partial<ReviewSource> => ({
    async loadOrganizationTeam(id) {
      const team = await demo.loadOrganizationTeam(id)

      return team && { ...team, ...change(team) }
    }
  })
})

const press =
  (name: string, dialog: string): Play =>
  async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name }))
    await screen.findByRole("dialog", { name: dialog })
  }

const pickFromMenu =
  (name: string, dialog: string): Play =>
  async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "More" }))
    await userEvent.click(await screen.findByRole("menuitem", { name }))
    await screen.findByRole("dialog", { name: dialog })
  }

export const Team: Story = {}

export const TeamToLookAt: Story = { parameters: withTeam(() => ({ canChange: false })) }

export const EmptyTeam: Story = { parameters: withTeam(() => ({ people: [], projects: [], isMine: false })) }

export const EveryProject: Story = { parameters: withTeam(() => ({ projects: [], hasAllProjects: true })) }

export const NobodyCanApprove: Story = {
  parameters: withTeam(({ people }) => ({ people: people.map(({ person }) => ({ person, role: "viewer" })) })),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("combobox", { name: "Approval of Contoso Air booking" }))
    await screen.findAllByText("Everyone in this team is a viewer")
  }
}

export const AddingPeople: Story = {
  play: async (context) => {
    await press("Add people", "Add people to Booking")(context)
    await context.userEvent.click(await screen.findByRole("checkbox", { name: /^Mona Kane/ }))
  }
}

export const AddingProjects: Story = {
  play: async (context) => {
    await press("Add project", "Add projects to Booking")(context)
    await context.userEvent.click(await screen.findByRole("checkbox", { name: /^Contoso miles/ }))
  }
}

export const PersonRemoved: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: /^Remove Daisy/ }))
    await screen.findByText(/isn’t in Booking anymore$/)
  }
}

export const RenamingTheTeam: Story = { play: pickFromMenu("Rename", "Rename the team") }

export const RenamingToATakenName: Story = {
  play: async (context) => {
    await pickFromMenu("Rename", "Rename the team")?.(context)
    const field = screen.getByRole("textbox", { name: "Name" })
    await context.userEvent.clear(field)
    await context.userEvent.type(field, "Payments")
    await screen.findByText("There is already a team called Payments.")
  }
}

export const DeletingTheTeam: Story = { play: pickFromMenu("Delete", "Delete Booking?") }

export const DeletingASharedTeam: Story = {
  parameters: withTeam(({ projects }) => ({
    projects: projects.map((project) => ({ ...project, isOnlyHere: false }))
  })),
  play: pickFromMenu("Delete", "Delete Booking?")
}

export const LoadingTeam: Story = { parameters: { source: () => ({ loadOrganizationTeam: neverAnswers }) } }

export const TeamUnavailable: Story = { parameters: { source: () => ({ loadOrganizationTeam: failsToAnswer }) } }

export const MissingTeam: Story = { parameters: { url: "/team/unknown" } }

export const NotAvailableYet: Story = {
  parameters: { source: () => ({ loadOrganizationTeam: async () => notImplemented("organizationTeams") }) }
}
