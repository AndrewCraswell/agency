import type { Meta, StoryObj } from "@storybook/react-vite"
import { screen } from "storybook/test"
import type { OrganizationPeople } from "../../../../review/model.ts"
import { notImplemented } from "../../../../review/notImplemented.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { failsToAnswer, neverAnswers, withLongNames, withNothingWaiting } from "../../../testing/sources.ts"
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

export const ReviewsWithLongNames: Story = { parameters: { source: withLongNames } }

export const NothingWaiting: Story = { parameters: { source: withNothingWaiting } }

export const JustYou: Story = {
  parameters: {
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      listTeam: async () => (await demo.listTeam()).slice(0, 1)
    })
  }
}

export const ReviewsToLookAt: Story = {
  parameters: {
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      listOrganizationTeams: async () => ({ ...(await demo.listOrganizationTeams()), canChange: false })
    })
  }
}

export const JustYouWithoutInviting: Story = {
  parameters: {
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      listTeam: async () => (await demo.listTeam()).slice(0, 1),
      listOrganizationTeams: async () => ({ ...(await demo.listOrganizationTeams()), canChange: false })
    })
  }
}

export const NotAvailableYet: Story = {
  parameters: {
    source: () => ({
      listTeam: async () => notImplemented("team"),
      listOrganizationTeams: async () => notImplemented("organizationTeams")
    })
  }
}

export const Loading: Story = { parameters: { source: () => ({ listTeam: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ listTeam: failsToAnswer }) } }

export const Teams: Story = { parameters: teamsPage }

export const TeamsWithLongNames: Story = { parameters: { ...teamsPage, source: withLongNames } }

/** A team can also have every project, or none yet. */
export const EveryProjectOrNone: Story = {
  parameters: {
    ...teamsPage,
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      async listOrganizationTeams() {
        const { teams, ...organization } = await demo.listOrganizationTeams()
        const [first, second, third] = teams

        return {
          ...organization,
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
      listOrganizationTeams: async () => ({ ...(await demo.listOrganizationTeams()), canChange: false })
    })
  }
}

export const NoTeamYet: Story = {
  parameters: {
    ...teamsPage,
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      listOrganizationTeams: async () => ({ ...(await demo.listOrganizationTeams()), teams: [] })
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
  parameters: { ...teamsPage, source: () => ({ listOrganizationTeams: neverAnswers }) }
}

export const TeamsUnavailable: Story = {
  parameters: { ...teamsPage, source: () => ({ listOrganizationTeams: failsToAnswer }) }
}

export const TeamsNotAvailableYet: Story = {
  parameters: {
    ...teamsPage,
    source: () => ({ listOrganizationTeams: async () => notImplemented("organizationTeams") })
  }
}

const peoplePage = { url: "/team?tab=people" }

/** The demo, with something about everyone in the organization changed. */
const withPeople = (change: (people: OrganizationPeople) => Partial<OrganizationPeople>) => ({
  ...peoplePage,
  source: (demo: ReviewSource): Partial<ReviewSource> => ({
    async listOrganizationPeople() {
      const people = await demo.listOrganizationPeople()

      return { ...people, ...change(people) }
    }
  })
})

/** Opens the dialog behind an entry in someone's menu. */
const openFor =
  (person: string, entry: string): Story["play"] =>
  async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: `More for ${person}` }))
    await userEvent.click(await screen.findByRole("menuitem", { name: entry }))
    await screen.findByRole("dialog")
  }

export const People: Story = { parameters: peoplePage }

export const PeopleToLookAt: Story = {
  parameters: {
    ...peoplePage,
    source: (demo: ReviewSource): Partial<ReviewSource> => ({
      listOrganizationPeople: async () => ({ ...(await demo.listOrganizationPeople()), canChange: false }),
      listOrganizationTeams: async () => ({ ...(await demo.listOrganizationTeams()), canChange: false })
    })
  }
}

export const NobodyFound: Story = {
  parameters: peoplePage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByRole("searchbox", { name: "Find a person" }), "zoe")
    await canvas.findByText("Nobody is called “zoe”")
  }
}

export const MenuOfAPerson: Story = {
  parameters: peoplePage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "More for Kat Larsson" }))
    await screen.findByRole("menuitem", { name: "Remove from Contoso" })
  }
}

export const MenuOfAGuest: Story = {
  parameters: peoplePage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "More for Cecil Folk" }))
    await screen.findByRole("menuitem", { name: "Make member" })
  }
}

export const MenuOfAnInvitation: Story = {
  parameters: peoplePage,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "More for sam@fabrikam.com" }))
    await screen.findByRole("menuitem", { name: "Send again" })
  }
}

export const InvitationExpired: Story = {
  parameters: withPeople(({ people }) => ({
    people: people.map((person) => (person.expiresAt ? { ...person, expiresAt: "2026-01-01T00:00:00Z" } : person))
  }))
}

export const ChangingTeams: Story = {
  parameters: peoplePage,
  play: openFor("Kat Larsson", "Change teams")
}

export const RemovingSomeone: Story = {
  parameters: peoplePage,
  play: openFor("Kat Larsson", "Remove from Contoso")
}

export const RemovingAGuest: Story = {
  parameters: peoplePage,
  play: openFor("Cecil Folk", "Remove from Contoso design system")
}

export const MakingAGuestAMember: Story = {
  parameters: peoplePage,
  play: openFor("Cecil Folk", "Make member")
}

/** The only admin tries to become a reviewer. */
export const LastAdmin: Story = {
  parameters: withPeople(({ people }) => ({
    people: people.map((person) => (person.name === "Mona Kane" ? { ...person, role: "reviewer" } : person))
  })),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("combobox", { name: "Role of Ada Kowalski" }))
    await userEvent.click(await screen.findByRole("option", { name: "Reviewer" }))
    await canvas.findByText("Make someone else an admin first.")
  }
}

export const LoadingPeople: Story = {
  parameters: { ...peoplePage, source: () => ({ listOrganizationPeople: neverAnswers }) }
}

export const PeopleUnavailable: Story = {
  parameters: { ...peoplePage, source: () => ({ listOrganizationPeople: failsToAnswer }) }
}

export const PeopleNotAvailableYet: Story = {
  parameters: {
    ...peoplePage,
    source: () => ({ listOrganizationPeople: async () => notImplemented("organizationPeople") })
  }
}
