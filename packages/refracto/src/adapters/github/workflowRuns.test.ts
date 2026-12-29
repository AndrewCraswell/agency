import { json } from "node:stream/consumers"
import { beforeEach, describe, expect, it } from "vite-plus/test"
import { startHost } from "../../fixtures/startHost.ts"
import { githubWorkflowRuns } from "./workflowRuns.ts"

const REPOSITORY = "/repos/ada/shop"
const FILE = ".github/workflows/refracto.yml"
const START = `POST ${REPOSITORY}/actions/workflows/refracto.yml/dispatches`
const RUN = `GET ${REPOSITORY}/actions/runs/5`
const AGAIN = `POST ${REPOSITORY}/actions/runs/5/rerun`
const ACTIVITY = `GET ${REPOSITORY}/activity?per_page=100`
const GRAPHQL = "POST /graphql"
const FIRST_ID = "2026-01-07T12-00-00-5-1Z"

interface Answer {
  status?: number
  body: unknown
}

interface GithubAnswers {
  [request: string]: Answer | Answer[]
}

/** What GitHub answers. An answer that is a list has the next one each time, and the last one stays. */
let answers: GithubAnswers
let sent: [request: string, body: unknown][]

const says = (status: number, message: string): Answer => ({ status, body: { message } })

interface RunChanges {
  run_attempt?: number
  run_started_at?: string
  status?: string
}

const runWith = (changes: RunChanges = {}): Answer => ({
  body: {
    id: 5,
    run_attempt: 1,
    run_started_at: "2026-01-07T12:00:00Z",
    status: "queued",
    html_url: "https://github.example/ada/shop/actions/runs/5",
    head_branch: "buttons",
    head_sha: "abc",
    head_repository: { full_name: "ada/shop", owner: { login: "ada" } },
    head_commit: { message: "Bigger buttons\n\nMuch bigger.", author: { name: "Ada", email: "ada@example.com" } },
    repository: { full_name: "ada/shop" },
    ...changes
  }
})

const tip = (name: string, committedDate: string) => ({
  name,
  target: { message: `Change ${name}\n\nMore.`, committedDate, author: { name: "Ada", email: "ada@example.com" } }
})

const push = (branch: string, type = "push") => ({ activity_type: type, ref: `refs/heads/${branch}` })

beforeEach(() => {
  sent = []
  answers = {}
})

async function openGithub() {
  const apiUrl = await startHost(async (request) => {
    const name = `${request.method} ${request.url}`
    sent.push([
      name,
      request.headers["content-length"] === "0" || request.method === "GET" ? null : await json(request)
    ])
    const [answer = says(404, "Not Found"), ...next] = [answers[name] ?? []].flat()
    const { status = 200, body } = answer

    if (next.length > 0) {
      answers[name] = next
    }

    return { status, body: JSON.stringify(body) }
  })

  return githubWorkflowRuns({
    repository: "ada/shop",
    readToken: async () => "token-of-ada",
    apiUrl: apiUrl.replace(/\/$/, ""),
    lookAgainMs: 1
  })
}

describe("starting a run", () => {
  it("starts the workflow for a branch, and knows the ID that the run keeps", async () => {
    answers = { [START]: { body: { workflow_run_id: 5 } }, [RUN]: [says(404, "Not Found"), runWith()] }
    const github = await openGithub()

    expect(await github.start(FILE, "buttons")).toEqual({
      kind: "started",
      run: {
        id: FIRST_ID,
        branch: "buttons",
        commit: "abc",
        title: "Bigger buttons",
        author: { name: "Ada", email: "ada@example.com" },
        startedAt: "2026-01-07T12:00:00Z"
      }
    })
    expect(sent[0]).toEqual([START, { ref: "buttons", return_run_details: true }])
  })

  it.each([
    [422, "Workflow does not have 'workflow_dispatch' trigger", { kind: "noTrigger" }],
    [403, "Resource not accessible by integration", { kind: "notAllowed" }],
    [
      422,
      "Cannot trigger a 'workflow_dispatch' on a disabled workflow",
      { kind: "refused", message: "Refracto’s workflow is turned off on GitHub." }
    ],
    [422, "No ref found for: buttons", { kind: "refused", message: "ada/shop has no branch buttons anymore." }],
    [404, "Not Found", { kind: "refused", message: `ada/shop has no ${FILE} on its main branch.` }]
  ])("says why GitHub refuses (%i, %s)", async (status, message, result) => {
    answers = { [START]: says(status, message) }

    expect(await (await openGithub()).start(FILE, "buttons")).toEqual(result)
  })

  it.each([403, 422, 502])("fails when GitHub answers with something else (%i)", async (status) => {
    answers = { [START]: says(status, "Something else") }

    await expect((await openGithub()).start(FILE, "buttons")).rejects.toThrow("Something else")
  })
})

describe("starting a run again", () => {
  it("waits for the next attempt, which has an ID of its own", async () => {
    const again = runWith({ run_attempt: 2, run_started_at: "2026-01-08T09:30:00Z" })
    const over = runWith({ status: "completed" })
    answers = { [RUN]: [over, over, again], [AGAIN]: { status: 201, body: {} } }

    expect(await (await openGithub()).startAgain(FIRST_ID)).toMatchObject({
      kind: "started",
      run: { id: "2026-01-08T09-30-00-5-2Z", startedAt: "2026-01-08T09:30:00Z" }
    })
  })

  it("leaves a run alone that is still going", async () => {
    answers = { [RUN]: runWith({ status: "in_progress" }) }

    expect(await (await openGithub()).startAgain(FIRST_ID)).toEqual({
      kind: "refused",
      message: "This run is going again already."
    })
    expect(sent).toEqual([[RUN, null]])
  })

  it("asks GitHub nothing about a run from someone’s computer", async () => {
    expect(await (await openGithub()).startAgain("2026-01-07T12-00-00-000Z")).toMatchObject({ kind: "refused" })
    expect(sent).toEqual([])
  })

  it.each([
    ["Resource not accessible by integration", { kind: "notAllowed" }],
    ["This workflow is already running", { kind: "refused", message: "This run is going again already." }],
    [
      "Unable to retry this workflow run because it was created over a month ago",
      { kind: "refused", message: "This run is more than a month old, so GitHub can’t start it again." }
    ]
  ])("says why GitHub refuses (%s)", async (message, result) => {
    answers = { [RUN]: runWith({ status: "completed" }), [AGAIN]: says(403, message) }

    expect(await (await openGithub()).startAgain(FIRST_ID)).toEqual(result)
  })

  it("says who has to help when Refracto may not even look at the run", async () => {
    answers = { [RUN]: says(403, "Resource not accessible by integration") }

    expect(await (await openGithub()).startAgain(FIRST_ID)).toEqual({ kind: "notAllowed" })
    expect(sent).toEqual([[RUN, null]])
  })

  it("says that GitHub deleted the run", async () => {
    expect(await (await openGithub()).startAgain(FIRST_ID)).toEqual({
      kind: "refused",
      message: "GitHub doesn’t have this run anymore."
    })
  })
})

describe("finding branches", () => {
  const main = tip("main", "2026-01-01T00:00:00Z")

  it("starts with the main branch, and the ones that someone pushed to last", async () => {
    answers = {
      [ACTIVITY]: {
        body: [push("gone"), push("old"), push("new"), push("old"), push("deleted", "branch_deletion")]
      },
      [GRAPHQL]: {
        body: {
          data: {
            repository: {
              main,
              branch0: null,
              branch1: tip("old", "2026-01-02T00:00:00Z"),
              branch2: tip("new", "2026-01-03T00:00:00Z")
            }
          }
        }
      }
    }

    const branches = await (await openGithub()).findBranches("")

    expect(branches.map(({ name, isMain }) => [name, isMain])).toEqual([
      ["main", true],
      ["new", false],
      ["old", false]
    ])
    expect(branches[1]).toMatchObject({
      title: "Change new",
      author: { name: "Ada", email: "ada@example.com" },
      committedAt: "2026-01-03T00:00:00Z"
    })
    expect(sent[1]?.[1]).toMatchObject({
      variables: { branch0: "refs/heads/gone", branch1: "refs/heads/old", branch2: "refs/heads/new" }
    })
  })

  it("only finds the branches with a text in their name", async () => {
    const found = { nodes: [tip("buttons-old", "2026-01-02T00:00:00Z"), tip("buttons", "2026-01-03T00:00:00Z")] }
    answers = { [GRAPHQL]: { body: { data: { repository: { main, found } } } } }

    const branches = await (await openGithub()).findBranches("butt")

    expect(branches.map(({ name }) => name)).toEqual(["buttons", "buttons-old"])
    expect(sent[0]?.[1]).toMatchObject({ variables: { text: "butt" } })
  })

  it("fails when GitHub only sends problems", async () => {
    answers = { [GRAPHQL]: { body: { data: { repository: null }, errors: [{ message: "Something broke" }] } } }

    await expect((await openGithub()).findBranches("butt")).rejects.toThrow("didn't send the branches")
  })
})
