import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import { notImplemented } from "../../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { failsToAnswer, neverAnswers, withNothingWaiting } from "../../../testing/sources.ts"
import { TeamPage } from "./TeamPage.tsx"

const meta = {
  title: "Pages/Team",
  component: TeamPage,
  parameters: { url: "/team" }
} satisfies Meta<typeof TeamPage>

export default meta

type Story = StoryObj<typeof meta>

const teamsPage = { url: "/team?tab=teams" }

export const ReviewsWaiting: Story = {}

export const NothingWaiting: Story = { parameters: { source: withNothingWaiting } }

export const JustYou: Story = {
  parameters: {
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      listTeam: async () => (await demo.listTeam()).slice(0, 1)
    })
  }
}

export const NotAvailableYet: Story = {
  parameters: {
    source: () => ({
      listTeam: async () => notImplemented("team"),
      listCompanyTeams: async () => notImplemented("companyTeams")
    })
  }
}

export const Loading: Story = { parameters: { source: () => ({ listTeam: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ listTeam: failsToAnswer }) } }

export const Teams: Story = { parameters: teamsPage }

/** A team can also have every project, or none yet. */
export const EveryProjectOrNone: Story = {
  parameters: {
    ...teamsPage,
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      async listCompanyTeams() {
        const { teams, ...company } = await demo.listCompanyTeams()
        const [first, second, third] = teams

        return {
          ...company,
          teams: [
            ...(first ? [{ ...first, projectCount: null }] : []),
            ...(second ? [{ ...second, projectCount: 0, pictures: [] }] : []),
            ...(third ? [{ ...third, projectCount: 0, pictures: [], people: [], peopleCount: 0 }] : [])
          ]
        }
      }
    })
  }
}

export const TeamsToLookAt: Story = {
  parameters: {
    ...teamsPage,
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      listCompanyTeams: async () => ({ ...(await demo.listCompanyTeams()), canChange: false })
    })
  }
}

export const NoTeamYet: Story = {
  parameters: {
    ...teamsPage,
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      listCompanyTeams: async () => ({ ...(await demo.listCompanyTeams()), teams: [] })
    })
  }
}

export const NoTeamFound: Story = {
  parameters: teamsPage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("searchbox", { name: "Find a team" }), "marketing")
    await canvas.findByText("No team is called “marketing”")
  }
}

export const NewTeam: Story = {
  parameters: teamsPage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "New team" }))
    await userEvent.type(await screen.findByRole("textbox", { name: "Name" }), "Travel")
    await userEvent.type(screen.getByRole("combobox", { name: "Projects" }), "miles")
    await userEvent.click(await screen.findByRole("option", { name: "Contoso miles" }))
  }
}

export const TeamNameTaken: Story = {
  parameters: teamsPage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "New team" }))
    await userEvent.type(await screen.findByRole("textbox", { name: "Name" }), "Booking")
    await screen.findByText("There is already a team called Booking.")
  }
}

export const LoadingTeams: Story = {
  parameters: { ...teamsPage, source: () => ({ listCompanyTeams: neverAnswers }) }
}

export const TeamsUnavailable: Story = {
  parameters: { ...teamsPage, source: () => ({ listCompanyTeams: failsToAnswer }) }
}

export const TeamsNotAvailableYet: Story = {
  parameters: { ...teamsPage, source: () => ({ listCompanyTeams: async () => notImplemented("companyTeams") }) }
}
