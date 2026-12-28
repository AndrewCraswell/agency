import { json } from "node:stream/consumers"
import { beforeEach, describe, expect, it } from "vite-plus/test"
import { ExpiredConnectionError } from "../../contracts/expiredConnection.ts"
import type { Proposal } from "../../contracts/proposals.ts"
import { startHost } from "../../fixtures/startHost.ts"
import { githubProposals } from "./proposals.ts"

const FILE = ".github/workflows/refracto.yml"
const HEAD = "/repos/ada/shop"
const PULL_REQUEST = { title: "Add Refracto", number: 412, html_url: "https://github.example/ada/shop/pull/412" }
const LINK = { title: "Add Refracto", number: 412, url: PULL_REQUEST.html_url }

const TEXT = "name: Refracto – new\n"

const PROPOSAL: Proposal = {
  branch: "refracto-setup-1",
  mainBranch: "release/next",
  path: FILE,
  write: () => TEXT,
  title: "Add Refracto",
  description: "Takes pictures."
}

const FIND = `GET ${HEAD}/pulls?state=open&head=ada%3Arefracto-setup-1`
const MAIN = `GET ${HEAD}/git/ref/heads/release/next`
const BRANCH = `GET ${HEAD}/git/ref/heads/refracto-setup-1`
const READ = `GET ${HEAD}/contents/${FILE}?ref=refracto-setup-1`
const ADD_BRANCH = `POST ${HEAD}/git/refs`
const MOVE_BRANCH = `PATCH ${HEAD}/git/refs/heads/refracto-setup-1`
const SAVE = `PUT ${HEAD}/contents/${FILE}`
const OPEN = `POST ${HEAD}/pulls`

interface GithubAnswers {
  [request: string]: { status?: number; body: unknown }
}

const base64 = (text: string) => Buffer.from(text).toString("base64")
const at = (sha: string) => ({ body: { object: { sha } } })
const says = (status: number, message: string) => ({ status, body: { message } })

/** What GitHub answers. Everything else is missing. */
let answers: GithubAnswers

/** What changed something, and with which body. */
let changes: [request: string, body: unknown][]

beforeEach(() => {
  changes = []
  answers = {
    [FIND]: { body: [] },
    [MAIN]: at("sha-of-main"),
    [ADD_BRANCH]: { status: 201, body: {} },
    [MOVE_BRANCH]: { body: {} },
    [SAVE]: { status: 201, body: {} },
    [OPEN]: { status: 201, body: PULL_REQUEST }
  }
})

async function openGithub() {
  const apiUrl = await startHost(async (request) => {
    const name = `${request.method} ${request.url}`

    if (request.method !== "GET") {
      changes.push([name, await json(request)])
    }

    const { status = 200, body } = answers[name] ?? says(404, "Not Found")

    return { status, body: JSON.stringify(body) }
  })

  return githubProposals({
    repository: "ada/shop",
    readToken: async () => "token-of-ada",
    apiUrl: apiUrl.replace(/\/$/, "")
  })
}

const listChanges = () => changes.map(([name]) => name)

describe("opening a pull request", () => {
  it("adds the file on a new branch", async () => {
    const github = await openGithub()

    expect(await github.open(PROPOSAL)).toEqual({ kind: "opened", pullRequest: LINK })
    expect(changes).toEqual([
      [ADD_BRANCH, { ref: "refs/heads/refracto-setup-1", sha: "sha-of-main" }],
      [SAVE, { message: "Add Refracto", content: base64(TEXT), branch: "refracto-setup-1" }],
      [OPEN, { title: "Add Refracto", body: "Takes pictures.", head: "refracto-setup-1", base: "release/next" }]
    ])
  })

  it("replaces the file that the branch has already", async () => {
    answers[READ] = { body: { sha: "sha-of-file", content: base64("name: Refracto\n") } }
    const github = await openGithub()

    await github.open(PROPOSAL)

    expect(changes[1]).toMatchObject([SAVE, { sha: "sha-of-file" }])
  })

  it("starts from what the branch has, where someone may have changed the file", async () => {
    answers[FIND] = { body: [PULL_REQUEST] }
    answers[READ] = { body: { sha: "sha-of-file", content: base64("name: Ada’s\n") } }
    const github = await openGithub()

    await github.open({ ...PROPOSAL, write: (existing) => `${existing}on: push\n` })

    expect(changes[0]).toMatchObject([SAVE, { content: base64("name: Ada’s\non: push\n") }])
  })

  it("brings an open one up to date, and leaves its branch where it is", async () => {
    answers[FIND] = { body: [PULL_REQUEST] }
    answers[READ] = { body: { sha: "sha-of-file", content: base64("name: Refracto\n") } }
    const github = await openGithub()

    expect(await github.open(PROPOSAL)).toEqual({ kind: "opened", pullRequest: LINK })
    expect(listChanges()).toEqual([SAVE])
  })

  it("changes nothing when the open one has the same file", async () => {
    answers[FIND] = { body: [PULL_REQUEST] }
    answers[READ] = { body: { sha: "sha-of-file", content: base64(TEXT) } }
    const github = await openGithub()

    expect(await github.open(PROPOSAL)).toEqual({ kind: "opened", pullRequest: LINK })
    expect(changes).toEqual([])
  })

  it.each([{ status: 200, body: {} }, says(422, "Update is not a fast forward")])(
    "uses the branch of a closed one again, without losing commits ($status)",
    async (answer) => {
      answers[BRANCH] = at("sha-of-branch")
      answers[MOVE_BRANCH] = answer
      const github = await openGithub()

      expect(await github.open(PROPOSAL)).toMatchObject({ kind: "opened" })
      expect(changes[0]).toEqual([MOVE_BRANCH, { sha: "sha-of-main", force: false }])
      expect(listChanges()).toEqual([MOVE_BRANCH, SAVE, OPEN])
    }
  )

  it("finds the one that someone else opened at the same time", async () => {
    answers[ADD_BRANCH] = says(422, "Reference already exists")
    const github = await openGithub()
    const open = answers[OPEN]!

    Object.defineProperty(answers, OPEN, {
      get() {
        answers[FIND] = { body: [PULL_REQUEST] }

        return { ...open, ...says(422, "A pull request already exists for ada:refracto-setup-1.") }
      }
    })

    expect(await github.open(PROPOSAL)).toEqual({ kind: "opened", pullRequest: LINK })
  })
})

describe("what stands in the way", () => {
  it.each([
    [ADD_BRANCH, "Resource not accessible by integration"],
    [OPEN, "Resource not accessible by integration"],
    [
      SAVE,
      "refusing to allow a GitHub App to create or update workflow `.github/workflows/refracto.yml` without `workflows` permission"
    ]
  ])("is a permission that Refracto lacks (%s)", async (request, message) => {
    answers[request] = says(403, message)
    const github = await openGithub()

    expect(await github.open(PROPOSAL)).toEqual({ kind: "notAllowed" })
  })

  it.each([
    [ADD_BRANCH, 422, "Repository rule violations found\n\nCannot create ref due to creations being restricted."],
    [SAVE, 409, "Repository rule violations found\n\nCommits must have verified signatures."],
    [SAVE, 403, "You're not authorized to push to this branch."]
  ])("is a rule of the repository (%s, %i)", async (request, status, message) => {
    answers[request] = says(status, message)
    const github = await openGithub()

    expect(await github.open(PROPOSAL)).toEqual({ kind: "branchRefused" })
  })

  it("is anything else, which nobody can explain", async () => {
    answers[OPEN] = says(422, "Validation Failed")
    const github = await openGithub()

    await expect(github.open(PROPOSAL)).rejects.toThrow("GitHub answered with 422 (Validation Failed).")
  })

  it("is an account that GitHub doesn't know any more", async () => {
    answers[FIND] = says(401, "Bad credentials")
    const github = await openGithub()

    await expect(github.open(PROPOSAL)).rejects.toThrow(ExpiredConnectionError)
  })
})

describe("finding the open pull request", () => {
  it("works by the name of its branch", async () => {
    answers[FIND] = { body: [PULL_REQUEST] }
    const github = await openGithub()

    expect(await github.find("refracto-setup-1")).toEqual(LINK)
  })

  it.each([403, 404])("has no answer while Refracto may not look (%i)", async (status) => {
    answers[FIND] = says(status, "Resource not accessible by integration")
    const github = await openGithub()

    expect(await github.find("refracto-setup-1")).toBeNull()
  })
})
