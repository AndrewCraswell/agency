import { expect, it } from "vite-plus/test"
import { prepareProject } from "../fixtures/dashboard.ts"
import { createOrganization } from "../fixtures/organization.ts"
import { createProject } from "./createProject.ts"
import { deleteProject, editProject, listProjects, setUpProject, showProject, showUsage } from "./projects.ts"

const now = () => new Date("2026-03-02T12:00:00Z")

async function prepare() {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()
  const { source, state } = createOrganization()
  dashboard.source = source

  const read = async (command: () => Promise<number | void>) => {
    clearOutput()
    await command()

    const text = readOutput()

    return text.startsWith("{") ? text : text.replaceAll(/ {2,}/g, " | ")
  }

  const listChanges = () => dashboard.requests.filter((request) => !request.startsWith("GET"))

  return { dashboard, keys, listChanges, parts: { keys, now }, read, state }
}

it("lists every project by team, also those that the first answer leaves out", async () => {
  const { parts, read } = await prepare()

  const text = await read(() => listProjects({}, parts))

  expect(text).toContain("Shop | contoso/shop/packages/web | 312 stories | 2 hours ago | 2 need a review")
  expect(text).toMatch(/Web platform\n[^\n]*Shop[^\n]*\nIcons \| contoso\/icons \| Needs its workflow/)
  expect(text).toMatch(/In no team\nDocs \| contoso\/docs \| No runs yet/)
  expect(text).toContain("refracto runs --project Shop")
})

it("finds projects by name, repository, or team", async () => {
  const { parts, read } = await prepare()

  const find = async (flags: { find?: string; team?: string }) => {
    const { projects } = JSON.parse(await read(() => listProjects({ ...flags, json: true }, parts)))

    return projects.map(({ name }: { name: string }) => name)
  }

  expect(await find({})).toEqual(["Shop", "Icons", "Docs"])
  expect(await find({ find: "contoso/ic" })).toEqual(["Icons"])
  expect(await find({ find: "platform" })).toEqual(["Shop", "Icons"])
  expect(await find({ team: "design" })).toEqual(["Shop"])
  expect(await read(() => listProjects({ find: "none" }, parts))).toContain("No projects like this")

  const { projects } = JSON.parse(await read(() => listProjects({ team: "design", json: true }, parts)))

  expect(projects).toEqual([
    {
      id: "shop",
      name: "Shop",
      organization: { id: "contoso", name: "Contoso" },
      teams: [
        { id: "team-1", name: "Design" },
        { id: "team-2", name: "Web platform" }
      ],
      repository: "contoso/shop",
      folder: "packages/web",
      storyCount: 312,
      newestRun: { state: "review", startedAt: "2026-03-02T10:00:00Z" },
      waitingRuns: 2,
      needsSetup: false
    }
  ])
})

it("shows a project, and what it still needs", async () => {
  const { dashboard, keys, read, state } = await prepare()

  expect(await read(() => showProject(undefined, {}, keys))).toContain("Open to | Design, Web platform")

  state.step = "pullRequest"
  const text = await read(() => showProject(undefined, {}, keys))

  expect(text).toContain("Setup | Waits for its workflow")
  expect(text).toContain("refracto projects setup shop")
  expect(JSON.parse(await read(() => showProject(undefined, { json: true }, keys)))).toMatchObject({
    setup: "pullRequest"
  })

  dashboard.answers.set("/api/projects/shop/first-run", { status: 403, body: { message: "No.", code: "viewer" } })
  expect(JSON.parse(await read(() => showProject(undefined, { json: true }, keys)))).toMatchObject({ setup: null })
})

it("says how much a project would capture", async () => {
  const { keys, read } = await prepare()

  expect(await read(() => showUsage(undefined, {}, keys))).toContain("Pushes in the last month | 420")

  expect(JSON.parse(await read(() => showUsage(undefined, { json: true }, keys)))).toMatchObject({
    pushes: 420,
    storyFiles: 96,
    public: false
  })
})

it("creates a project for the Storybook around this folder", async () => {
  const { keys, read, state } = await prepare()

  const text = await read(() => createProject({ teams: "design" }, keys))

  expect(text).toContain("Created web")
  expect(text).toContain("refracto projects setup created")

  expect(state.projects.at(-1)).toMatchObject({
    name: "web",
    repository: "contoso/shop",
    folder: "packages/web",
    teamIds: ["team-1"],
    isOpenToEveryone: false
  })
})

it("creates a project for a folder and a repository that someone names", async () => {
  const { keys, read, state } = await prepare()

  await read(() =>
    createProject({ repository: "contoso/new", folder: "./apps/mail/", name: "Mail", openTo: "everyone" }, keys)
  )

  expect(state.projects.at(-1)).toMatchObject({
    name: "Mail",
    repository: "contoso/new",
    folder: "apps/mail",
    isOpenToEveryone: true
  })
})

it.each([
  { flags: {}, code: "choiceNeeded", message: "Choose who can open the project" },
  { flags: { openTo: "teams" as const }, code: "choiceNeeded", message: "Choose who can open the project" },
  { flags: { teams: "Sales" }, code: "teamNotFound", message: "There is no team called Sales" },
  { flags: { teams: "Design", organization: "Fabrikam" }, code: "notAllowed", message: "called Fabrikam" },
  {
    flags: { teams: "Design", repository: "contoso/shop" },
    code: "choiceNeeded",
    message: "contoso/shop has several Storybooks. Name the folder of one with --folder:\npackages/web\npackages/mail"
  }
])("creates nothing before everything is clear: $message", async ({ flags, code, message }) => {
  const { keys, listChanges } = await prepare()

  await expect(createProject(flags, keys)).rejects.toMatchObject({ code, message: expect.stringContaining(message) })
  expect(listChanges()).toEqual([])
})

it("creates no second project for a Storybook, and none without one", async () => {
  const { keys, listChanges, state } = await prepare()
  state.storybooks = [{ folder: "packages/web", name: "web", projectId: "shop" }]

  await expect(createProject({ teams: "Design" }, keys)).rejects.toMatchObject({
    message: "This Storybook has a project already. It's called Shop.",
    next: "refracto projects show shop"
  })

  state.storybooks = []
  await expect(createProject({ teams: "Design" }, keys)).rejects.toMatchObject({ code: "storybookNeeded" })
  expect(listChanges()).toEqual([])
})

it("opens the pull request with the workflow, or says who stands in the way", async () => {
  const { keys, read, state } = await prepare()

  const text = await read(() => setUpProject(undefined, { captureOn: "refracto" }, keys))

  expect(text).toContain("#12 | https://github.com/contoso/shop/pull/12")
  expect(state.captureOn).toBe("refracto")

  await read(() => setUpProject(undefined, { captureOn: "github" }, keys))
  expect(state.captureOn).toBe("github")

  await read(() => setUpProject(undefined, {}, keys))
  expect(state.captureOn).toBeNull()

  await expect(setUpProject(undefined, { captureOn: "http://contoso.com" }, keys)).rejects.toMatchObject({
    code: "invalidOption"
  })

  state.setup = { kind: "notAllowed", settingsUrl: "https://github.com/settings" }
  await expect(setUpProject(undefined, {}, keys)).rejects.toThrow("allow this first: https://github.com/settings")
  state.setup = { kind: "branchRefused" }
  await expect(setUpProject(undefined, {}, keys)).rejects.toMatchObject({ code: "notAllowed", next: "refracto init" })
})

it("changes the name of a project, and who can open it", async () => {
  const { keys, listChanges, read } = await prepare()

  await expect(editProject(undefined, {}, keys)).rejects.toMatchObject({ code: "valueNeeded" })
  await expect(editProject(undefined, { teams: "Sales" }, keys)).rejects.toMatchObject({ code: "teamNotFound" })
  expect(listChanges()).toEqual([])

  const text = await read(() => editProject(undefined, { name: "Web shop", teams: "web platform" }, keys))

  expect(text).toContain("Changed Web shop")
  expect(text).toContain("Open to | Web platform")

  const answer = JSON.parse(await read(() => editProject(undefined, { openTo: "everyone", json: true }, keys)))
  expect(answer).toMatchObject({ name: "Web shop", openToEveryone: true, teams: [{ name: "Web platform" }] })
})

it("deletes a project only when someone agrees", async () => {
  const { dashboard, keys, listChanges, read, state } = await prepare()
  dashboard.lists.set("/api/projects?text=shop", [
    { name: "Contoso", projects: [{ id: "shop", name: "Shop", folder: null }], teams: [] }
  ])

  await expect(deleteProject("shop", {}, keys)).rejects.toMatchObject({
    code: "confirmationNeeded",
    message: "Delete Shop from Contoso? Its runs and pictures are gone then, for everyone. Add --yes to agree."
  })

  state.step = "pullRequest"

  await expect(deleteProject("shop", {}, keys)).rejects.toMatchObject({
    message: "Delete Shop from Contoso? It has no runs yet. Add --yes to agree."
  })

  expect(listChanges()).toEqual([])

  expect(await read(() => deleteProject("shop", { yes: true }, keys))).toContain("Deleted Shop")
  expect(state.projects.map(({ id }) => id)).toEqual(["icons", "docs"])
})
