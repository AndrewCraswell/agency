import { createHash } from "node:crypto"
import { createServer } from "node:http"
import { json } from "node:stream/consumers"
import { isString } from "es-toolkit"
import { expect, it, onTestFinished } from "vite-plus/test"
import { z } from "zod"
import { testRecordStore } from "../contract-tests/recordStoreContract.ts"
import type { BaselineScope } from "../contracts/baselines.ts"
import { memoryObjects } from "../fixtures/memoryObjects.ts"
import { githubBaselines } from "./githubBaselines.ts"
import { runsIn } from "./objectStorage.ts"

const PREFIX = "/repos/ada/shop/"

const scope: BaselineScope = {
  project: "shop",
  branch: "feature/buttons",
  commit: "abc",
  environment: { id: "linux-a", os: "linux", browser: "chromium", browserVersion: "151" }
}

const added = { key: "button/default", from: null, to: { image: "one", violations: {} } }

/** Stands in for GitHub: keeps the files of each branch in memory, and refuses a change to an outdated file. */
async function startFakeGithub() {
  const branches = new Map<string, Map<string, string>>()
  /** Every content that was ever committed. Git keeps the old ones too. */
  const blobs = new Map<string, string>()
  const commits: string[] = []
  const shaOf = (content: string) => createHash("sha1").update(content).digest("hex")

  const server = createServer(async (request, response) => {
    const { method = "", url = "", headers } = request
    const { pathname, searchParams } = new URL(url, "http://localhost")
    const path = decodeURIComponent(pathname.slice(PREFIX.length))

    const send = <Body>(status: number, body: Body) =>
      response.writeHead(status).end(isString(body) ? body : JSON.stringify(body))

    if (headers.authorization !== "Bearer token-of-ada") {
      send(401, { message: "Bad credentials" })
    } else if (path.startsWith("git/blobs/")) {
      const content = blobs.get(path.slice("git/blobs/".length))
      send(content === undefined ? 404 : 200, content ?? { message: "Not Found" })
    } else if (method === "PUT") {
      const body = z
        .object({ branch: z.string(), content: z.string(), sha: z.string().optional(), message: z.string() })
        .parse(await json(request))

      const files = branches.get(body.branch!) ?? new Map<string, string>()
      const current = files.get(path)

      if (current === undefined ? body.sha : shaOf(current) !== body.sha) {
        send(body.sha ? 409 : 422, { message: "The file has changed" })
      } else {
        const content = Buffer.from(body.content!, "base64").toString()
        blobs.set(shaOf(content), content)
        branches.set(body.branch!, files.set(path, content))
        commits.push(`${body.branch}: ${body.message}`)
        send(200, {})
      }
    } else {
      const files = [...(branches.get(searchParams.get("ref") ?? "") ?? [])]
      send(
        files.length > 0 ? 200 : 404,
        files.map(([file, content]) => ({ name: file.split("/").at(-1), sha: shaOf(content) }))
      )
    }
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()

  if (!(address instanceof Object)) {
    throw new Error("Expected a listening TCP server")
  }

  onTestFinished(() => void server.close())

  const connect = (token = "token-of-ada") =>
    githubBaselines({
      repository: "ada/shop",
      folder: "apps/shop/.refracto/baselines",
      readToken: async () => token,
      apiUrl: `http://127.0.0.1:${address.port}`
    })

  return { commits, connect }
}

testRecordStore("githubBaselines", async () => {
  const baselines = (await startFakeGithub()).connect()

  // The contract tests use the main branch, which this store refuses to change.
  const onBranch = <T extends { branch: string }>(tested: T): T => ({ ...tested, branch: "feature/buttons" })

  return {
    ...runsIn(memoryObjects(), "shop"),
    loadBaselines: (tested) => baselines.loadBaselines(onBranch(tested)),
    findPreviousBaselines: (tested) => baselines.findPreviousBaselines(onBranch(tested)),
    updateBaselines: (tested, changes) => baselines.updateBaselines(onBranch(tested), changes)
  }
})

it("commits to the pull request's own branch", async () => {
  const { commits, connect } = await startFakeGithub()
  const baselines = connect()
  await baselines.updateBaselines(scope, [added])

  expect(commits).toEqual(["feature/buttons: Approve 1 change in Refracto"])
  expect((await baselines.loadBaselines(scope))?.entries).toEqual({ "button/default": added.to })
  expect(await baselines.loadBaselines({ ...scope, branch: "feature/cards" })).toBeNull()
})

it("says in the commit when stories were only marked as flaky", async () => {
  const { commits, connect } = await startFakeGithub()
  const baselines = connect()
  const approved = { image: "one", violations: {} }
  const marked = { ...approved, flaky: true } as const

  const light = { key: "button/light", from: null, to: approved }
  const dark = { ...light, key: "button/dark" }

  await baselines.updateBaselines(scope, [light, dark])
  await baselines.updateBaselines(
    scope,
    [light, dark].map(({ key }) => ({ key, from: approved, to: marked }))
  )
  await baselines.updateBaselines(scope, [{ key: light.key, from: marked, to: approved }])

  expect(commits.slice(1)).toEqual([
    "feature/buttons: Mark 1 story as flaky in Refracto",
    "feature/buttons: Take the flaky mark off 1 story in Refracto"
  ])
  expect((await baselines.loadBaselines(scope))?.entries).toEqual({ [light.key]: approved, [dark.key]: marked })
})

it("doesn't commit to the main branch or to a fork", async () => {
  const { commits, connect } = await startFakeGithub()

  await expect(connect().updateBaselines({ ...scope, branch: "main" }, [added])).rejects.toThrow("main branch")
  await expect(connect().updateBaselines({ ...scope, branch: "eve:main" }, [added])).rejects.toThrow("fork")
  expect(commits).toEqual([])
})

it("says why GitHub refused, without the token", async () => {
  const { connect } = await startFakeGithub()

  await expect(connect("expired").loadBaselines(scope)).rejects.toThrow("GitHub answered with 401 (Bad credentials).")
})
