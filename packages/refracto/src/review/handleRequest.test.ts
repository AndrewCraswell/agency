import { describe, expect, it, vi } from "vite-plus/test"
import { createDemoSource } from "../../demo/createDemoSource.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"
import { handleReviewRequest } from "./handleRequest.ts"
import { notImplemented } from "./notImplemented.ts"
import type { ReviewSource } from "./source.ts"

async function ask(path: string, options: { method?: string; body?: object; source?: Partial<ReviewSource> } = {}) {
  const { method = "GET", body, source } = options
  const request = new Request(`http://localhost${path}`, { method, ...(body && { body: JSON.stringify(body) }) })
  const response = await handleReviewRequest({ ...createDemoSource(), ...source }, request)

  return { status: response.status, body: await response.json() }
}

describe("answering the review app", () => {
  it("sends one run, and says when there is no such run", async () => {
    expect(await ask("/api/runs/1042")).toMatchObject({ status: 200, body: { id: "1042" } })
    expect(await ask("/api/runs/1")).toMatchObject({ status: 404 })
  })

  it("sends a run in parts, and says when a part doesn’t exist", async () => {
    const { status, body } = await ask("/api/runs/1042/overview")

    expect(status).toBe(200)
    expect(body).toMatchObject({ id: "1042", seen: expect.any(String) })
    expect(body).not.toHaveProperty("changes")

    const { body: list } = await ask("/api/runs/1042/stories?group=change&from=1&count=2&text=")

    expect(list).toMatchObject({ groups: { change: expect.any(Number) }, stories: expect.any(Array) })
    expect(list.stories.length).toBeLessThanOrEqual(2)

    const { body: all } = await ask("/api/runs/1042/stories")
    const [{ id }] = all.stories

    expect(await ask(`/api/runs/1042/stories/${id}`)).toMatchObject({ status: 200, body: { id } })
    expect(await ask("/api/runs/1042/stories/gone")).toMatchObject({ status: 404 })
    expect(await ask("/api/runs/1/overview")).toMatchObject({ status: 404 })
    expect(await ask("/api/runs/1/stories")).toMatchObject({ status: 404 })
  })

  it.each(["count=0", "count=1000", "from=-1&group=change", "from=5", "group=other"])(
    "refuses a part of a list with %s",
    async (query) => {
      expect(await ask(`/api/runs/1042/stories?${query}`)).toMatchObject({ status: 400 })
    }
  )

  it("passes on what an approval of everything covers", async () => {
    const submitReview = vi.fn<ReviewSource["submitReview"]>(async () => undefined)
    const approvesReady = { seen: "all page", leavesOpen: { "button--primary": ["default"] } }
    const body = { verdicts: {}, acceptedIssues: {}, note: "", approvesReady }
    await ask("/api/runs/1042/review", { method: "POST", body, source: { submitReview } })

    expect(submitReview).toHaveBeenCalledWith("1042", expect.objectContaining({ approvesReady }))
  })

  it("searches the runs, and links to the next page", async () => {
    const demo = createDemoSource()
    const runs = (await demo.listRuns()).slice(0, 1)
    const findRuns = vi.fn<ReviewSource["findRuns"]>(async () => ({ runs, next: "2026-01-02" }))

    const load = (query: string) =>
      handleReviewRequest({ ...demo, findRuns }, new Request(`http://localhost/api/runs${query}`))

    const response = await load("?state=review&state=approved&author=Kat+Larsson&pullRequest=142&limit=1")

    expect(await response.json()).toEqual(runs)
    expect(response.headers.get("link")).toBe(
      '<?state=review&state=approved&author=Kat+Larsson&pullRequest=142&limit=1&before=2026-01-02>; rel="next"'
    )
    expect(findRuns).toHaveBeenLastCalledWith({
      limit: 1,
      author: "Kat Larsson",
      pullRequest: 142,
      states: ["review", "approved"]
    })

    findRuns.mockResolvedValue({ runs: [], next: null })

    expect((await load("?branch=main")).headers.has("link")).toBe(false)
    expect(findRuns).toHaveBeenLastCalledWith({ limit: 20, branch: "main" })
  })

  it.each(["state=done", "limit=0", "limit=1000", "before=../x", "commit=main", "pullRequest=x", "autor=ada"])(
    "refuses a search for %s",
    async (query) => {
      expect(await ask(`/api/runs?${query}`)).toMatchObject({ status: 400, body: { code: "invalidRequest" } })
    }
  )

  it("sends a run the way it was saved", async () => {
    const saved = { run: null, mine: null, outcome: "capturing", replacedBy: null, reviewers: [] } as const
    const source = { loadSavedRun: async (id: string) => (id === "1" ? saved : null) }

    expect(await ask("/api/runs/1/record", { source })).toEqual({ status: 200, body: saved })
    expect(await ask("/api/runs/2/record", { source })).toMatchObject({ status: 404, body: { code: "notFound" } })
  })

  it("sends the small copy of a picture, or the picture itself when there is none", async () => {
    const baseline = new TextEncoder().encode("RIFF....WEBP")
    const picture = new Uint8Array([1])
    const preview = new Uint8Array([2])

    const source = {
      ...createDemoSource(),
      readPicture: async (id: string) => (id === "baseline" ? baseline : picture),
      readPreview: async (id: string) => (id === "wide" ? preview : null)
    }

    const load = async (id: string) => {
      const response = await handleReviewRequest(source, new Request(`http://localhost/api/previews/${id}`))

      return [response.headers.get("content-type"), new Uint8Array(await response.arrayBuffer())]
    }

    expect(await load("wide")).toEqual(["image/webp", preview])
    expect(await load("old")).toEqual(["image/png", picture])
    expect(await load("baseline")).toEqual(["image/webp", baseline])
  })

  it("names the feature when something isn’t built yet", async () => {
    const source = { listTeam: async () => notImplemented("team") }

    expect(await ask("/api/team", { source })).toEqual({
      status: 501,
      body: { message: "The team page isn’t available yet", code: "notBuilt", feature: "team" }
    })
  })

  it("looks for projects, and finds one team with all of its projects", async () => {
    const [found, team] = await Promise.all([
      ask("/api/projects?text=check-in"),
      ask("/api/projects/teams/design-systems")
    ])

    expect(found.body).toMatchObject([
      { teams: expect.arrayContaining([expect.objectContaining({ projectCount: 1 })]) }
    ])
    expect(team).toMatchObject({ status: 200, body: { name: "Design systems", projectCount: 5 } })
    expect(await ask("/api/projects/teams/nobody")).toMatchObject({ status: 404 })
  })

  it("sets up an organization under a trimmed name, and refuses one without a name", async () => {
    const createOrganization = vi.fn<ReviewSource["createOrganization"]>(async () => ({ organizationId: "one" }))

    const setUp = (name: string) =>
      ask("/api/organizations", { method: "POST", body: { name }, source: { createOrganization } })

    expect(await setUp(" Contoso ")).toEqual({ status: 200, body: { organizationId: "one" } })
    expect(await setUp("  ")).toMatchObject({ status: 400 })
    expect(createOrganization.mock.calls).toEqual([["Contoso"]])
  })

  it("looks into a repository, whose path has a slash", async () => {
    const repository = encodeURIComponent("contoso/web-ui")

    expect(await ask(`/api/repositories/${repository}/storybooks`)).toMatchObject({
      body: expect.arrayContaining([expect.objectContaining({ folder: "packages/data-grid", project: null })])
    })
    expect(await ask(`/api/repositories/${repository}/folders?parent=packages`)).toMatchObject({
      body: expect.arrayContaining([expect.objectContaining({ path: "packages/data-grid" })])
    })
  })

  it("says when a Storybook already is a project, and refuses one without a name or without anyone who could open it", async () => {
    const project = {
      organizationId: "contoso",
      repository: "contoso/web-ui",
      folder: "packages/forms",
      teamIds: [],
      isOpenToEveryone: true
    }

    expect(await ask("/api/projects", { method: "POST", body: { ...project, name: "Forms" } })).toMatchObject({
      status: 409
    })
    expect(await ask("/api/projects", { method: "POST", body: { ...project, name: " " } })).toMatchObject({
      status: 400
    })
    expect(
      await ask("/api/projects", { method: "POST", body: { ...project, name: "Forms", isOpenToEveryone: false } })
    ).toMatchObject({ status: 400 })
  })

  it("refuses a review with an unknown verdict, and saves nothing", async () => {
    const submitReview = vi.fn<ReviewSource["submitReview"]>()
    const body = { verdicts: { story: "maybe" }, acceptedIssues: {}, note: "" }

    expect(await ask("/api/runs/1042/review", { method: "POST", body, source: { submitReview } })).toMatchObject({
      status: 400
    })
    expect(submitReview).not.toHaveBeenCalled()
  })

  it("says why it refuses a decision, in a way that a program can tell apart", async () => {
    const submitReview = () => Promise.reject(new DecisionRefusedError("Button failed, so it can’t be approved."))
    const body = { verdicts: {}, acceptedIssues: {}, note: "" }

    expect(await ask("/api/runs/1042/review", { method: "POST", body, source: { submitReview } })).toMatchObject({
      status: 422,
      body: { code: "decisionRefused", message: "Button failed, so it can’t be approved." }
    })
  })

  it("refuses decisions on a run that a newer one replaced", async () => {
    const review = { verdicts: {}, acceptedIssues: {}, note: "" }
    const flaky = { storyIds: ["button--primary"], isFlaky: true }
    const refusal = { status: 409, body: { message: expect.stringContaining("A newer run replaced this one") } }

    expect(await ask("/api/runs/1041b/review", { method: "POST", body: review })).toMatchObject(refusal)
    expect(await ask("/api/runs/1041b/flaky-stories", { method: "PUT", body: flaky })).toMatchObject(refusal)
  })

  it("changes, adds, and removes review rules", async () => {
    const source = createDemoSource()
    const reviewer = { kind: "person", id: "kat" }
    const rule = { reviewer, condition: "issues", isOptional: false }

    expect(await ask("/api/settings/reviews/rules", { method: "POST", body: rule, source })).toMatchObject({
      status: 200
    })

    const added = (await source.loadReviewSettings()).rules.find(
      (candidate) => candidate.reviewer.kind === "person" && candidate.reviewer.person.id === "kat"
    )

    expect(added).toMatchObject({ condition: "issues", isOptional: false })

    const url = `/api/settings/reviews/rules/${added?.id}`
    await ask(url, { method: "PATCH", body: { isOptional: true }, source })
    expect((await source.loadReviewSettings()).rules).toContainEqual({ ...added, isOptional: true })

    await ask(url, { method: "DELETE", source })
    expect((await source.loadReviewSettings()).rules.map(({ id }) => id)).not.toContain(added?.id)
  })

  it.each([
    { path: "/api/settings/email", method: "PUT", body: { topics: ["gossip"], pace: "now" } },
    { path: "/api/settings/reviews", method: "PATCH", body: { neededApprovals: 0 } },
    { path: "/api/settings/reviews/rules", method: "POST", body: { reviewer: { kind: "owners", id: "x" } } }
  ])("refuses settings that don’t exist at $path, and saves nothing", async ({ path, method, body }) => {
    const source = createDemoSource()
    const before = [await source.loadEmailSettings(), await source.loadReviewSettings()]

    expect(await ask(path, { method, body, source })).toMatchObject({ status: 400 })
    expect([await source.loadEmailSettings(), await source.loadReviewSettings()]).toEqual(before)
  })

  it("searches for every kind, or for the one that someone chose", async () => {
    expect(await ask("/api/search?text=TABS")).toMatchObject({
      status: 200,
      body: {
        counts: { components: 1, stories: 1 },
        results: [{ component: { name: "Tabs" } }, { story: { id: "tabs--vertical" } }]
      }
    })
    expect(await ask("/api/search?text=tabs&kind=stories")).toMatchObject({
      status: 200,
      body: { results: [{ kind: "stories" }] }
    })
    expect(await ask("/api/search?text=tabs&kind=gossip")).toMatchObject({ status: 400 })
  })
})
