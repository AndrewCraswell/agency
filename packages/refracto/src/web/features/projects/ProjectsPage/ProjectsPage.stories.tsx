import type { Meta, StoryObj } from "@storybook/react-vite"
import type { OrganizationProjects, ProjectSummary } from "../../../../review/model.ts"
import { sortProjects } from "../../../../review/projects.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { failsToAnswer, neverAnswers, withLongNames } from "../../../testing/sources.ts"
import { ProjectsPage } from "./ProjectsPage.tsx"

const meta = {
  title: "Pages/Projects",
  component: ProjectsPage,
  parameters: { url: "/projects" }
} satisfies Meta<typeof ProjectsPage>

export default meta

type Story = StoryObj<typeof meta>

const withOrganizations = (change: (organization: OrganizationProjects) => readonly OrganizationProjects[]) => ({
  source: (demo: ReviewSource) => ({
    listProjects: async (text: string) => (await demo.listProjects(text)).flatMap(change)
  })
})

const projectsOf = ({ teams }: OrganizationProjects): ProjectSummary[] =>
  sortProjects(teams.filter(({ isMine }) => isMine).flatMap(({ projects }) => projects))

export const Projects: Story = {}

export const AllTeams: Story = { parameters: { url: "/projects?teams=all" } }

export const ManyProjects: Story = { parameters: { url: "/projects?teams=all", isCrowded: true } }

export const LongNames: Story = { parameters: { source: withLongNames } }

export const TwoOrganizations: Story = {
  parameters: withOrganizations((organization) => [
    { ...organization, teams: organization.teams.slice(0, 2) },
    {
      ...organization,
      id: "fabrikam",
      name: "Fabrikam",
      canCreate: false,
      teams: organization.teams
        .filter(({ name }) => name === "Internal tools")
        .map((team) => ({ ...team, isMine: true }))
    }
  ])
}

export const Searching: Story = { parameters: { url: "/projects?filter=check" } }

export const NothingMatches: Story = { parameters: { url: "/projects?filter=bokking" } }

export const NoProjectsInYourTeams: Story = {
  parameters: {
    url: "/projects?teams=mine",
    ...withOrganizations((organization) => [
      { ...organization, teams: organization.teams.filter(({ isMine }) => !isMine) }
    ])
  }
}

export const WithoutTeams: Story = {
  parameters: withOrganizations((organization) => [{ ...organization, teams: [], projects: projectsOf(organization) }])
}

export const AGuest: Story = {
  parameters: withOrganizations((organization) => [
    { ...organization, canCreate: false, teams: [], projects: projectsOf(organization).slice(0, 1) }
  ])
}

export const OnYourOwnComputer: Story = {
  parameters: withOrganizations((organization) => [
    {
      ...organization,
      name: null,
      teams: [],
      projects: projectsOf(organization)
        .filter(({ isOpen }) => isOpen)
        .map((project) => ({ ...project, repository: null, folder: null }))
    }
  ])
}

export const NoProjectsYet: Story = {
  parameters: withOrganizations((organization) => [{ ...organization, teams: [] }])
}

export const NoProjectsForAViewer: Story = {
  parameters: withOrganizations((organization) => [{ ...organization, canCreate: false, teams: [] }])
}

export const Loading: Story = { parameters: { source: () => ({ listProjects: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ listProjects: failsToAnswer }) } }
