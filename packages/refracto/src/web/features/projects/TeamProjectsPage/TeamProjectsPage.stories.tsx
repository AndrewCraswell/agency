import type { Meta, StoryObj } from "@storybook/react-vite"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { TeamProjectsPage } from "./TeamProjectsPage.tsx"

const meta = {
  title: "Pages/Projects of a team",
  component: TeamProjectsPage,
  parameters: { url: "/projects/teams/design-systems" }
} satisfies Meta<typeof TeamProjectsPage>

export default meta

type Story = StoryObj<typeof meta>

export const Team: Story = {}

export const ManyProjects: Story = { parameters: { isCrowded: true } }

export const NothingMatches: Story = { parameters: { url: "/projects/teams/design-systems?filter=bokking" } }

export const NoTeam: Story = { parameters: { url: "/projects/teams/none" } }

export const Missing: Story = { parameters: { url: "/projects/teams/nobody" } }

export const Loading: Story = { parameters: { source: () => ({ loadTeamProjects: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ loadTeamProjects: failsToAnswer }) } }
