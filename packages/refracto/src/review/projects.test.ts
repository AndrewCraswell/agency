import { describe, expect, it } from "vite-plus/test"
import type { ProjectSummary, RunOutcome } from "./model.ts"
import { describeTeam, findNeed, findProjects, sortProjects } from "./projects.ts"

const PROJECT: ProjectSummary = {
  id: "ui",
  name: "Design system",
  repository: "contoso/web-ui",
  folder: "packages/ui",
  pictures: [],
  storyCount: 318,
  newestRun: { outcome: "approved", startedAt: "2026-05-04" },
  waiting: null,
  isOpen: false
}

const TEAM = { id: "booking", name: "Booking", position: 0, isMine: true, people: [] }

const ranAt = (id: string, outcome: RunOutcome, startedAt: string): ProjectSummary => ({
  ...PROJECT,
  id,
  name: id,
  repository: `contoso/${id}`,
  newestRun: { outcome, startedAt }
})

const waitsSince = (id: string, startedAt: string): ProjectSummary => ({
  ...ranAt(id, "review", startedAt),
  waiting: { count: 1, startedAt }
})

const withoutRun = { ...PROJECT, id: "new", name: "new", storyCount: null, newestRun: null }
const namesOf = (projects: readonly ProjectSummary[]) => projects.map(({ name }) => name)

describe("what a project needs", () => {
  it.each([
    ["review", waitsSince("a", "2026-05-01")],
    ["review", { ...waitsSince("a", "2026-05-01"), newestRun: { outcome: "rejected", startedAt: "2026-05-02" } }],
    ["fix", ranAt("a", "rejected", "2026-05-01")],
    ["setup", withoutRun],
    ["nothing", ranAt("a", "approved", "2026-05-01")],
    ["nothing", ranAt("a", "unchanged", "2026-05-01")]
  ] satisfies [string, ProjectSummary][])("is a %s", (need, project) => {
    expect(findNeed(project)).toBe(need)
  })
})

it("puts what needs someone first, and then what ran last", () => {
  const projects = [
    ranAt("done, old", "approved", "2026-05-01"),
    withoutRun,
    ranAt("done, newer", "unchanged", "2026-05-08"),
    ranAt("rejected", "rejected", "2026-05-09"),
    waitsSince("waits, old", "2026-05-02"),
    waitsSince("waits, newer", "2026-05-03")
  ]

  expect(namesOf(sortProjects(projects))).toEqual([
    "waits, newer",
    "waits, old",
    "rejected",
    "new",
    "done, newer",
    "done, old"
  ])
})

it.each([
  ["design SYS", ["Design system"]],
  ["CONTOSO/shop", ["shop"]],
  [" web-ui ", ["Design system"]],
  ["packages", []],
  ["", ["Design system", "shop"]]
])("finds “%s” in the names of projects and repositories", (text, names) => {
  expect(namesOf(findProjects([PROJECT, ranAt("shop", "approved", "2026-05-01")], text))).toEqual(names)
})

describe("a team", () => {
  const projects = ["a", "b", "c", "d"].map((id) => ranAt(id, "approved", "2026-05-01"))

  it("shows three projects, and counts all of them", () => {
    const team = describeTeam(TEAM, [...projects, { ...PROJECT, repository: "contoso/a" }])

    expect(team).toMatchObject({ projectCount: 5, repositoryCount: 4 })
    expect(team.projects).toHaveLength(3)
    expect(describeTeam(TEAM, projects, { showsAll: true }).projects).toHaveLength(4)
  })

  it("keeps its number of repositories while someone searches", () => {
    expect(describeTeam(TEAM, projects, { text: "contoso/b" })).toMatchObject({
      projectCount: 1,
      repositoryCount: 4,
      projects: [{ name: "b" }]
    })
  })

  it("has all of its projects when its own name matches", () => {
    expect(describeTeam(TEAM, projects, { text: "book" }).projectCount).toBe(4)
  })

  it("has no project when nothing matches, also without a name", () => {
    expect(describeTeam({ ...TEAM, name: null }, projects, { text: "book" }).projectCount).toBe(0)
  })
})
