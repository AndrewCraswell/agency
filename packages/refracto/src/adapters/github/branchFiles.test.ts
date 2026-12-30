import { createServer } from "node:http"
import { text } from "node:stream/consumers"
import { expect, it, onTestFinished } from "vite-plus/test"
import { BRANCH, testBranchFiles } from "../../contract-tests/branchFilesContract.ts"
import { testRecordStore } from "../../contract-tests/recordStoreContract.ts"
import { fakeGit } from "../../fixtures/fakeGit.ts"
import { memoryObjects } from "../../fixtures/memoryObjects.ts"
import { gitBaselines } from "../gitBaselines.ts"
import { runsIn } from "../objectStorage.ts"
import { githubBranchFiles } from "./branchFiles.ts"

const PREFIX = "/repos/ada/shop/"

/** Stands in for GitHub with one repository. `requests` has the method and address of each request. */
async function startFakeGithub(git = fakeGit([BRANCH, "main"])) {
  const requests: string[] = []

  const server = createServer(async (request, response) => {
    const { method = "", url = "", headers } = request
    const path = url.startsWith(PREFIX) ? url.slice(PREFIX.length) : url
    const body = await text(request)
    requests.push(`${method} ${path}`)

    const { status, body: answer } =
      headers.authorization === "Bearer token-of-ada"
        ? (git.answer({ method, path, body }) ?? { status: 404, body: JSON.stringify({ message: "Not Found" }) })
        : { status: 401, body: JSON.stringify({ message: "Bad credentials" }) }

    response.writeHead(status).end(answer)
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()

  if (!(address instanceof Object)) {
    throw new Error("Expected a listening TCP server")
  }

  onTestFinished(() => void server.close())

  const options = {
    repository: "ada/shop",
    readToken: async () => "token-of-ada",
    apiUrl: `http://127.0.0.1:${address.port}`
  }

  return { options, requests }
}

testBranchFiles("githubBranchFiles", async () => githubBranchFiles((await startFakeGithub()).options))

testRecordStore("gitBaselines with GitHub", async () => {
  const { options } = await startFakeGithub()

  return {
    ...runsIn(memoryObjects()),
    // The contract tests use the main branch, which this store refuses to change.
    ...gitBaselines(githubBranchFiles(options), { folder: "apps/shop/.refracto/baselines", mainBranch: "trunk" })
  }
})

it("sends a large change in several parts, and makes one commit", async () => {
  const git = fakeGit([BRANCH])
  const { options, requests } = await startFakeGithub(git)
  const files = githubBranchFiles(options)
  const large = "x".repeat(600_000)

  await files.commit({
    branch: BRANCH,
    parent: (await files.findNewestCommit(BRANCH))!,
    files: new Map(["a", "b", "c"].map((path) => [path, large])),
    describe: () => "Approve"
  })

  expect(requests.filter((request) => request === "POST git/trees")).toHaveLength(3)
  expect(git.saved.map(({ message, files: saved }) => [message, [...saved.keys()]])).toEqual([
    ["Approve", ["a", "b", "c"]]
  ])
})

it("reads all of a file that GitHub cuts off", async () => {
  const files = githubBranchFiles((await startFakeGithub(fakeGit([BRANCH], { mostCharacters: 3 }))).options)
  const parent = (await files.findNewestCommit(BRANCH))!

  const contents = new Map([
    ["my files/long.json", "all of it"],
    ["short.json", "all"]
  ])

  await files.commit({ branch: BRANCH, parent, files: contents, describe: () => "Approve" })

  expect(await files.read((await files.findNewestCommit(BRANCH))!, [...contents.keys()])).toEqual(["all of it", "all"])
})

it("doesn't take a list that GitHub cuts off for the whole folder", async () => {
  const files = githubBranchFiles((await startFakeGithub(fakeGit([BRANCH], { mostNames: 2 }))).options)

  async function add(...paths: readonly string[]) {
    const parent = (await files.findNewestCommit(BRANCH))!
    await files.commit({
      branch: BRANCH,
      parent,
      files: new Map(paths.map((path) => [path, ""])),
      describe: () => "Approve"
    })

    return files.list((await files.findNewestCommit(BRANCH))!, "linux")
  }

  expect(await add("linux/a.json", "linux/b.json")).toEqual(["a.json", "b.json"])
  await expect(add("linux/c.json")).rejects.toThrow("GitHub didn't send all the files in linux")
})

it("doesn't take a commit that GitHub can't find for one without files", async () => {
  const files = githubBranchFiles((await startFakeGithub()).options)

  await expect(files.read("unknown", ["a.json"])).rejects.toThrow("GitHub didn't send the files of ada/shop.")
})

it("says why GitHub refused, without the token", async () => {
  const files = githubBranchFiles({ ...(await startFakeGithub()).options, readToken: async () => "expired" })

  await expect(files.findNewestCommit(BRANCH)).rejects.toThrow("GitHub answered with 401 (Bad credentials).")
})
