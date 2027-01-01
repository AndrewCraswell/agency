import { describe, expect, it, vi } from "vite-plus/test"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import worker from "./worker.ts"

const settings = {
  ASSETS: { fetch: async () => new Response("the app") },
  BUCKET: memoryBucket(),
  ADDRESS: "https://refracto.example.com",
  STORYBOOK_ADDRESS: "https://storybooks.example.net",
  ORGANIZATION: "contoso",
  PROJECT_ID: "shop",
  PROJECT: "@contoso/shop",
  REPOSITORY: "ada/shop",
  REPOSITORY_ID: "74",
  FOLDER: "apps/shop",
  SIGN_IN_SECRET: "a-long-random-text-that-is-only-for-this-test"
}

const context = { waitUntil: () => undefined }

it("names the settings that are missing", async () => {
  const answer = await worker.fetch(new Request("https://refracto.example.com/"), settings, context)

  expect(answer.status).toBe(503)
  expect(await answer.text()).toContain("still needs: GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET.")
})

it("signs people in on one address, and shows Storybooks on the other", async () => {
  const complete = { ...settings, GITHUB_CLIENT_ID: "client", GITHUB_CLIENT_SECRET: "secret" }
  const dashboard = await worker.fetch(new Request("https://refracto.example.com/"), complete, context)
  const site = await worker.fetch(new Request("https://storybooks.example.net/assets/index.js"), complete, context)

  expect(dashboard.headers.get("location")).toContain("https://github.com/login/oauth/authorize")
  expect(site.status).toBe(404)
})

it("can show each run's Storybook on an address of its own", async () => {
  vi.resetModules()
  const { default: newWorker } = await import("./worker.ts")

  const answer = await newWorker.fetch(
    new Request("https://shop-2026-01-07t12-00-00-000z.storybooks.example/?a=1"),
    {
      ...settings,
      STORYBOOK_ADDRESS: "https://*.storybooks.example",
      GITHUB_CLIENT_ID: "client",
      GITHUB_CLIENT_SECRET: "secret"
    },
    context
  )

  expect(answer.headers.get("location")).toBe(
    "https://refracto.example.com/projects/shop/storybooks/2026-01-07T12-00-00-000Z/?a=1"
  )
})

it("tells Cloudflare to stay awake for work after the answer", async () => {
  vi.resetModules()
  const work = Promise.resolve()

  vi.doMock("./dashboard.ts", () => ({
    createDashboard: () => async (_request: Request, doLater: (work: Promise<void>) => void) => {
      doLater(work)

      return new Response("the list")
    }
  }))

  const { default: newWorker } = await import("./worker.ts")
  const waitUntil = vi.fn<(work: Promise<void>) => void>()
  const complete = { ...settings, GITHUB_CLIENT_ID: "client", GITHUB_CLIENT_SECRET: "secret" }
  await newWorker.fetch(new Request("https://refracto.example.com/api/projects"), complete, { waitUntil })
  vi.doUnmock("./dashboard.ts")

  expect(waitUntil).toHaveBeenCalledExactlyOnceWith(work)
})

describe("signing in with WorkOS", () => {
  const withWorkos = { ...settings, SIGN_IN: "workos" }

  it("needs its own settings, and none about one project", async () => {
    vi.resetModules()
    const { default: newWorker } = await import("./worker.ts")
    const request = new Request("https://refracto.example.com/runs")

    expect(await (await newWorker.fetch(request, withWorkos, context)).text()).toContain(
      "still needs: GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, DATABASE, WORKOS_CLIENT_ID, WORKOS_API_KEY, GITHUB_APP."
    )

    const complete = {
      ...withWorkos,
      DATABASE: await memoryDatabase(),
      WORKOS_CLIENT_ID: "client",
      WORKOS_API_KEY: "key",
      GITHUB_APP: "refracto",
      GITHUB_CLIENT_ID: "client",
      GITHUB_CLIENT_SECRET: "secret"
    }

    expect((await newWorker.fetch(request, complete, context)).headers.get("location")).toBe(
      "https://refracto.example.com/sign-in?page=%2Fruns"
    )
  })
})
