import type { Meta, StoryObj } from "@storybook/react-vite"
import type { CompanyProjects } from "../../../../review/model.ts"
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

const withCompanies = (change: (companies: readonly CompanyProjects[]) => readonly CompanyProjects[]) => ({
  source: (demo: ReviewSource) => ({ listProjects: async () => change(await demo.listProjects()) })
})

export const Projects: Story = {}

export const ManyProjects: Story = { parameters: { isCrowded: true } }

export const TwoCompanies: Story = {
  parameters: withCompanies((companies) =>
    companies.flatMap((company) => [
      { ...company, projects: company.projects.slice(0, 2) },
      { id: "fabrikam", name: "Fabrikam", canCreate: false, projects: company.projects.slice(2, 3) }
    ])
  )
}

export const OnYourOwnComputer: Story = {
  parameters: withCompanies((companies) =>
    companies.map((company) => ({
      ...company,
      name: null,
      projects: company.projects.slice(0, 1).map((project) => ({ ...project, repository: null, folder: null }))
    }))
  )
}

export const NothingMatches: Story = { parameters: { url: "/projects?filter=bokking" } }

export const NoProjectsYet: Story = {
  parameters: withCompanies((companies) => companies.map((company) => ({ ...company, projects: [] })))
}

export const NoProjectsForAViewer: Story = {
  parameters: withCompanies((companies) => companies.map((company) => ({ ...company, canCreate: false, projects: [] })))
}

export const Loading: Story = { parameters: { source: () => ({ listProjects: neverAnswers }) } }

export const Unavailable: Story = { parameters: { source: () => ({ listProjects: failsToAnswer }) } }
