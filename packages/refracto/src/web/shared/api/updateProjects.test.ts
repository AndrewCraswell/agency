import { expect, it } from "vite-plus/test"
import { createDemoSource } from "../../../../demo/createDemoSource.ts"
import type { OrganizationProjects, ProjectSummary } from "../../../review/model.ts"
import { updateOrganizations, updateTeam } from "./updateProjects.ts"

const source = createDemoSource()
const count = (project: ProjectSummary, storyCount: number): ProjectSummary => ({ ...project, storyCount })

const describe = ({ teams, projects }: OrganizationProjects) =>
  [...teams.flatMap((team) => team.projects), ...projects].map(({ id, storyCount }) => [id, storyCount])

it("updates every project where it is, in teams and outside of them", async () => {
  const [organization] = await source.listProjects("")
  const { teams } = organization!
  const outside = teams.at(-1)!.projects
  const shown = [{ ...organization!, teams: teams.slice(0, -1), projects: outside }]

  // The server sorts by what the projects need now, and has more of them.
  const checked = shown.map((one) => ({
    ...one,
    teams: one.teams.map((team) => ({
      ...team,
      projects: team.projects.map((project) => count(project, 7)).reverse()
    })),
    projects: [count({ ...outside[0]!, id: "new" }, 7), ...outside.map((project) => count(project, 7))]
  }))

  const [updated] = updateOrganizations(shown, checked)

  expect(describe(updated!)).toEqual(describe(shown[0]!).map(([id]) => [id, 7]))
})

it("keeps a project that the newer answer doesn't have", async () => {
  const team = (await source.loadTeamProjects("design-systems"))!
  const [first, ...others] = team.projects
  const updated = updateTeam(team, { ...team, projects: others.map((project) => count(project, 7)) })

  expect(updated.projects.map(({ storyCount }) => storyCount)).toEqual([first!.storyCount, ...others.map(() => 7)])
})
