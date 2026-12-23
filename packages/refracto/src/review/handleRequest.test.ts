import { describe, expect, it, vi } from "vitest"
import { createDemoSource } from "../../demo/createDemoSource.ts"
import { handleReviewRequest } from "./handleRequest.ts"
import { notImplemented } from "./notImplemented.ts"
import type { ReviewSource } from "./source.ts"

async function ask(path: string, options: { method?: string; body?: object; source?: Partial<ReviewSource> } = {}) {
  const { method = "GET", body, source } = options
  const request = new Request(`http://localhost${path}`, { method, ...(body && { body: JSON.stringify(body) }) })
  const response = await handleReviewRequest({ ...createDemoSource(), ...source }, request)

  return { status: response.status, body: (await response.json()) as unknown }
}

describe("answering the review app", () => {
  it("sends one run, and says when there is no such run", async () => {
    expect(await ask("/api/runs/1042")).toMatchObject({ status: 200, body: { id: "1042" } })
    expect(await ask("/api/runs/1")).toMatchObject({ status: 404 })
  })

  it("names the feature when something isn’t built yet", async () => {
    const source = { listTeam: async () => notImplemented("team") }

    expect(await ask("/api/team", { source })).toEqual({
      status: 501,
      body: { message: "The team page isn’t available yet", feature: "team" }
    })
  })

  it("refuses a review with an unknown verdict, and saves nothing", async () => {
    const submitReview = vi.fn<ReviewSource["submitReview"]>()
    const body = { verdicts: { story: "maybe" }, acceptedIssues: {}, note: "" }

    expect(await ask("/api/runs/1042/review", { method: "POST", body, source: { submitReview } })).toMatchObject({
      status: 400
    })
    expect(submitReview).not.toHaveBeenCalled()
  })

  it("finds runs, stories to review, and components by any part of their name", async () => {
    expect(await ask("/api/search?text=TABS")).toMatchObject({
      status: 200,
      body: {
        changes: [{ runId: "1042", changeId: "tabs--vertical", name: "Tabs vertical" }],
        components: [{ name: "Tabs" }]
      }
    })
  })
})
