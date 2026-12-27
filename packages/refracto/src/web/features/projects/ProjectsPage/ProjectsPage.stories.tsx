import type { Meta, StoryObj } from "@storybook/react-vite"
import type { CompanyProjects, ProjectSummary } from "../../../../review/model.ts"
import { sortProjects } from "../../../../review/projects.ts"
import type { ReviewSource } from "../../../../review/source.ts"
import { failsToAnswer, neverAnswers } from "../../../testing/sources.ts"
import { ProjectsPage } from "./ProjectsPage.tsx"

const meta = {
  title: "Pages/Projects",
  component: ProjectsPage,
  parameters: { url: "/projects" }
} satisfies Meta<typeof ProjectsPage>

export default meta

type Story = StoryObj<typeof meta>

const withCompanies = (change: (company: CompanyProjects) => readonly CompanyProjects[]) => ({
  source: (demo: ReviewSource) => ({
    listProjects: async (text: string) => (await demo.listProjects(text)).flatMap(change)
  })
})

const projectsOf = ({ teams }: CompanyProjects): ProjectSummary[] =>
  sortProjects(teams.filter(({ isMine }) => isMine).flatMap(({ projects }) => projects))

export const Projects: Story = {}

export const AllTeams: Story = { parameters: { url: "/projects?teams=all" } }

export const ManyProjects: Story = { parameters: { url: "/projects?teams=all", isCrowded: true } }

export const TwoCompanies: Story = {
  parameters: withCompanies((company) => [
    { ...company, teams: company.teams.slice(0, 2) },
    {
      ...company,
      id: "fabrikam",
      name: "Fabrikam",
      canCreate: false,
      teams: company.teams.filter(({ name }) => name === "Internal tools").map((team) => ({ ...team, isMine: true }))
    }
  ])
}

export const Searching: Story = { parameters: { url: "/projects?filter=check" } }

export const NothingMatches: Story = { parameters: { url: "/projects?filter=bokking" } }

export const NoProjectsInYourTeams: Story = {
  parameters: {
    url: "/projects?teams=mine",
    ...withCompanies((company) => [{ ...company, teams: company.teams.filter(({ isMine }) => !isMine) }])
  }
}

export const WithoutTeams: Story = {
  parameters: withCompanies((company) => [{ ...company, teams: [], projects: projectsOf(company) }])
}

export const AGuest: Story = {
  parameters: withCompanies((company) => [
    { ...company, canCreate: false, teams: [], projects: projectsOf(company).slice(0, 1) }
  ])
}

export const OnYourOwnComputer: Story = {
  parameters: withCompanies((company) => [
    {
      ...company,
      name: null,
      teams: [],
      projects: projectsOf(company)
        .filter(({ isOpen }) => isOpen)
        .map((project) => ({ ...project, repository: null, folder: null }))
    }
  ])
}

export const NoProjectsYet: Story = { parameters: withCompanies((company) => [{ ...company, teams: [] }]) }

export const NoProjectsForAViewer: Story = {
  parameters: withCompanies((company) => [{ ...company, canCreate: false, teams: [] }])
}

export const Loading: Story = { parameters: { source: () => ({ listProjects: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ listProjects: failsToAnswer }) } }
