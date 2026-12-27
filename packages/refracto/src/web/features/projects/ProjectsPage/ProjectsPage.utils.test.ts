import { describe, expect, it } from "vite-plus/test"
import type { ProjectSummary } from "../../../../review/model.ts"
import { describeActivity, findProjects } from "./ProjectsPage.utils.ts"

const PROJECT: ProjectSummary = {
  id: "ui",
  name: "Design system",
  repository: "contoso/web-ui",
  folder: "packages/ui",
  pictures: [],
  newestRun: { outcome: "approved", startedAt: "today" },
  waiting: null,
  isOpen: false
}

const ageOf = (time: string) => (time === "yesterday" ? "Yesterday" : "8 min ago")

describe("what a card says about a project", () => {
  it.each([
    ["Last run 8 min ago", {}],
    ["Started 8 min ago", { newestRun: { outcome: "capturing", startedAt: "today" } }],
    ["1 run, yesterday", { waiting: { count: 1, startedAt: "yesterday" } }],
    ["3 runs, newest yesterday", { waiting: { count: 3, startedAt: "yesterday" } }],
    ["Waiting for the pull request", { newestRun: null }],
    ["No runs yet", { newestRun: null, repository: null }]
  ] satisfies [string, Partial<ProjectSummary>][])("is “%s”", (text, changes) => {
    expect(describeActivity({ ...PROJECT, ...changes }, ageOf)).toBe(text)
  })
})

describe("finding a project", () => {
  const shop = { ...PROJECT, id: "shop", name: "Shop", repository: "fabrikam/store", folder: null }

  const companies = [
    { id: "contoso", name: "Contoso", canCreate: true, projects: [PROJECT] },
    { id: "fabrikam", name: "Fabrikam", canCreate: false, projects: [shop] }
  ]

  it.each([
    ["design SYS", ["ui"]],
    ["fabrikam/", ["shop"]],
    [" packages ", ["ui"]],
    ["s", ["ui", "shop"]],
    ["nowhere", []]
  ])("looks for “%s” in names, repositories, and folders", (text, ids) => {
    const found = findProjects(companies, text)

    expect(found.flatMap(({ projects }) => projects.map(({ id }) => id))).toEqual(ids)
    expect(found.every(({ projects }) => projects.length > 0)).toBe(true)
  })
})
