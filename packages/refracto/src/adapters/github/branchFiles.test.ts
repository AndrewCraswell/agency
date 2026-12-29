import { createHash } from "node:crypto"
import { createServer } from "node:http"
import { json } from "node:stream/consumers"
import { isString } from "es-toolkit"
import { expect, it, onTestFinished } from "vite-plus/test"
import { z } from "zod"
import { testBranchFiles } from "../../contract-tests/branchFilesContract.ts"
import { testRecordStore } from "../../contract-tests/recordStoreContract.ts"
import { memoryObjects } from "../../fixtures/memoryObjects.ts"
import { gitBaselines } from "../gitBaselines.ts"
import { runsIn } from "../objectStorage.ts"
import { githubBranchFiles } from "./branchFiles.ts"

const PREFIX = "/repos/ada/shop/"

/** Stands in for GitHub: keeps the files of each branch in memory, and refuses a change to an outdated file. */
async function startFakeGithub() {
  const branches = new Map<string, Map<string, string>>()
  /** Every content that was ever committed. Git keeps the old ones too. */
  const blobs = new Map<string, string>()
  const newest = new Map<string, string>()
  let commits = 0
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
    } else if (path.startsWith("git/ref/heads/")) {
      const commit = newest.get(path.slice("git/ref/heads/".length))
      send(commit ? 200 : 404, commit ? { object: { sha: commit } } : { message: "Not Found" })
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
        const commit = shaOf(`commit ${(commits += 1)}`)
        newest.set(body.branch, commit)
        send(200, { commit: { sha: commit } })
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

  return {
    repository: "ada/shop",
    readToken: async () => "token-of-ada",
    apiUrl: `http://127.0.0.1:${address.port}`
  }
}

testBranchFiles("githubBranchFiles", async () => githubBranchFiles(await startFakeGithub()))

testRecordStore("gitBaselines with GitHub", async () => {
  // The contract tests use the main branch, which this store refuses to change.
  const options = { folder: "apps/shop/.refracto/baselines", mainBranch: "trunk" }

  return {
    ...runsIn(memoryObjects()),
    ...gitBaselines(githubBranchFiles(await startFakeGithub()), options)
  }
})

it("says why GitHub refused, without the token", async () => {
  const files = githubBranchFiles({ ...(await startFakeGithub()), readToken: async () => "expired" })

  await expect(files.list("feature/buttons", "baselines")).rejects.toThrow(
    "GitHub answered with 401 (Bad credentials)."
  )
})
