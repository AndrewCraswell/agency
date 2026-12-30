import { mkdir, writeFile } from "node:fs/promises"
import { request } from "node:http"
import path from "node:path"
import { text } from "node:stream/consumers"
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test"
import { createDemoSource } from "../../demo/createDemoSource.ts"
import { collect } from "../collect.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { serveReview } from "./server.ts"
import type { ReviewSource } from "./source.ts"
import { relist } from "./streamJson.ts"

async function startServer() {
  const folder = await createTemporaryFolder()
  const appDir = path.join(folder, "app")
  await mkdir(appDir)
  await writeFile(path.join(appDir, "index.html"), "<title>Refracto</title>")
  await writeFile(path.join(folder, "secret.txt"), "secret")
  const demo = createDemoSource()
  const openChecksPullRequest = vi.fn<ReviewSource["openChecksPullRequest"]>((next) => demo.openChecksPullRequest(next))
  const server = await serveReview({ source: { ...demo, openChecksPullRequest }, appDir, port: 0 })
  onTestFinished(() => server.close())

  /** `fetch` cleans up paths and won't change the host, so this sends requests as they are. */
  const send = (url: string, options: { method?: string; headers?: Record<string, string>; body?: string } = {}) =>
    new Promise<{ status: number; text: string }>((resolve, reject) => {
      const { method = "GET", headers, body } = options
      const { port } = new URL(server.url)
      request({ host: "127.0.0.1", port, path: url, method, headers: { host: `localhost:${port}`, ...headers } })
        .on("response", async (response) => {
          resolve({ status: response.statusCode ?? 0, text: await text(response) })
        })
        .on("error", reject)
        .end(body)
    })

  return { send, openChecksPullRequest, origin: server.url }
}

const settings = JSON.stringify({ ignoreBelowPercent: 0, flakyAfterRuns: null, blocksNewIssues: true })
const json = { "content-type": "application/json" }

describe("the review server", () => {
  it("opens the app on any of its addresses, but not for a missing file", async () => {
    const { send } = await startServer()

    expect(await send("/runs/1042")).toMatchObject({ status: 200, text: "<title>Refracto</title>" })
    expect(await send("/assets/missing.js")).toMatchObject({ status: 404 })
  })

  it("never sends a file from outside the app’s folder", async () => {
    const { send } = await startServer()

    expect((await send("/../secret.txt")).text).not.toContain("secret")
    expect((await send("/%2e%2e%2fsecret.txt")).text).not.toContain("secret")
  })

  it("takes changes from the app only, not from another website", async () => {
    const { send, openChecksPullRequest, origin } = await startServer()
    const change = { method: "POST", body: settings }

    expect(
      await send("/api/checks/pull-request", { ...change, headers: { ...json, origin: "https://example.com" } })
    ).toMatchObject({ status: 403 })
    expect(
      await send("/api/checks/pull-request", { ...change, headers: { "content-type": "text/plain", origin } })
    ).toMatchObject({ status: 403 })
    expect(openChecksPullRequest).not.toHaveBeenCalled()

    expect(await send("/api/checks/pull-request", { ...change, headers: { ...json, origin } })).toMatchObject({
      status: 200
    })
    expect(openChecksPullRequest).toHaveBeenCalledOnce()
  })

  it("takes a comment with as many large pictures as it may have", async () => {
    const { send, origin } = await startServer()
    const picture = { width: 1600, height: 1600, scale: 1, background: "transparent" }

    const pictures = Array.from({ length: 6 }, () => ({
      ...picture,
      url: `data:image/webp;base64,${"A".repeat(3_000_000)}`
    }))

    const body = JSON.stringify({ place: null, isBlocking: false, message: { text: "", mentions: [], pictures } })

    expect(
      await send("/api/runs/1042/conversations", { method: "POST", body, headers: { ...json, origin } })
    ).toMatchObject({ status: 200 })
  })

  it("refuses a website that points its own name at this computer", async () => {
    const { send } = await startServer()

    expect(await send("/api/runs", { headers: { host: "example.com" } })).toMatchObject({ status: 403 })
    expect(await send("/runs", { headers: { host: "example.com" } })).toMatchObject({ status: 400 })
  })
})

it("starts to send a long list before it has read all of it", async () => {
  const [component] = await collect(await createDemoSource().listComponents())
  const canGoOn = Promise.withResolvers<void>()

  const listComponents = async () =>
    relist(async function* () {
      for (let index = 0; index < 1000; index += 1) {
        yield component!
      }

      await canGoOn.promise
      yield component!
    })

  const server = await serveReview({ source: { ...createDemoSource(), listComponents }, appDir: ".", port: 0 })
  onTestFinished(() => server.close())

  // This would wait forever if the server collected the whole answer first.
  const response = await fetch(`${server.url}/api/components`)
  canGoOn.resolve()

  expect(await response.json()).toHaveLength(1001)
})
