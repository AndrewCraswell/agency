import { setTimeout } from "node:timers/promises"
import { orderBy, uniq } from "es-toolkit"
import { z } from "zod"
import { readCommitTitle } from "../../commitTitle.ts"
import type { BranchTip, RunAgainResult, StartWorkflowResult, WorkflowRuns } from "../../contracts/workflowRuns.ts"
import { findWorkflowRun } from "../../workflowRunId.ts"
import { activitySchema, isPush } from "./activity.ts"
import { checkAnswer, describeAnswer, githubApi, githubRequest, lacksPermission, type GithubApiOptions } from "./api.ts"
import { readGithubRun } from "./run.ts"

const FORBIDDEN = 403
const NOT_FOUND = 404
const UNPROCESSABLE = 422

/** More than anyone reads. Whoever looks for another branch types a part of its name. */
const MOST_BRANCHES = 20

/** GitHub lists branches by name, so the ones with the newest commits are only known among those that it sent. */
const PAGE_SIZE = 100

/** A new run can take a moment to show up. */
const MOST_LOOKS = 20
const LOOK_AGAIN_MS = 500

const NO_TRIGGER = /does not have '?workflow_dispatch'? trigger/i
const TURNED_OFF = /disabled workflow/i
const NO_BRANCH = /no ref found/i
const TOO_OLD = /over a month ago/i
const STILL_GOING = /already running/i

const STILL_GOING_MESSAGE = "This run is going again already."

const tipSchema = z.object({
  name: z.string(),
  target: z.object({
    message: z.string(),
    committedDate: z.string(),
    author: z.object({ name: z.string().nullish(), email: z.string().nullish() }).nullish()
  })
})

const tipsSchema = z.object({
  data: z.object({
    repository: z.looseObject({ main: tipSchema.nullish(), found: z.object({ nodes: z.array(tipSchema) }).optional() })
  })
})

const TIP = "fragment tip on Ref { name target { ... on Commit { message committedDate author { name email } } } }"

const startedSchema = z.object({ workflow_run_id: z.int() })

const runSchema = z.looseObject({
  run_attempt: z.int(),
  status: z.string().nullable(),
  repository: z.object({ full_name: z.string() })
})

const refuse = (message: string): RunAgainResult => ({ kind: "refused", message })

/** Starts workflows on GitHub. Refracto's app needs to be allowed to write actions. */
export function githubWorkflowRuns(options: GithubApiOptions & { lookAgainMs?: number }): WorkflowRuns {
  const { repository, lookAgainMs = LOOK_AGAIN_MS } = options
  const send = githubApi(options)
  const [owner, name] = repository.split("/")

  async function ask(parameters: string, selection: string, variables: Record<string, string>) {
    const query = `query($owner: String!, $name: String!${parameters}) {
      repository(owner: $owner, name: $name) { main: defaultBranchRef { ...tip } ${selection} }
    } ${TIP}`

    const response = await githubRequest(options)("/graphql", {
      method: "POST",
      body: JSON.stringify({ query, variables: { owner, name, ...variables } })
    })

    await checkAnswer(response)
    const answer = tipsSchema.safeParse(await response.json())

    if (!answer.success) {
      throw new Error(`GitHub didn't send the branches of ${repository}.`)
    }

    return answer.data.data.repository
  }

  /** The names of the branches that someone pushed to last. Some of them can be gone by now. */
  async function listRecentNames(): Promise<string[]> {
    const response = await send(`activity?per_page=${PAGE_SIZE}`)
    await checkAnswer(response)

    const pushes = activitySchema.parse(await response.json()).filter(isPush)

    return uniq(pushes.map(({ ref }) => ref)).slice(0, MOST_BRANCHES)
  }

  async function findRecent() {
    const refs = (await listRecentNames()).map((ref, index) => [`branch${index}`, ref] as const)

    const { main, ...others } = await ask(
      refs.map(([key]) => `, $${key}: String!`).join(""),
      refs.map(([key]) => `${key}: ref(qualifiedName: $${key}) { ...tip }`).join("\n"),
      Object.fromEntries(refs)
    )

    // A branch that is gone comes back as null.
    return { main, tips: refs.flatMap(([key]) => tipSchema.safeParse(others[key]).data ?? []) }
  }

  async function findByName(text: string) {
    const { main, found } = await ask(
      ", $text: String!",
      `found: refs(refPrefix: "refs/heads/", query: $text, first: ${PAGE_SIZE}) { nodes { ...tip } }`,
      { text }
    )

    return { main, tips: found?.nodes ?? [] }
  }

  /** Reads a run once it has got as far as this attempt. */
  async function readRun(workflowRun: number, attempt: number): Promise<RunAgainResult> {
    for (let look = 0; look < MOST_LOOKS; look += 1) {
      const response = await send(`actions/runs/${workflowRun}`)

      if (response.status !== NOT_FOUND) {
        await checkAnswer(response)
        const run = runSchema.parse(await response.json())

        if (run.run_attempt >= attempt) {
          const { id, branch, commit, title, author, startedAt } = readGithubRun({
            repository: run.repository,
            workflow_run: run
          })

          return { kind: "started", run: { id, branch, commit, title, author, startedAt } }
        }
      }

      await setTimeout(lookAgainMs)
    }

    throw new Error(`GitHub started run ${workflowRun}, but doesn't show it.`)
  }

  return {
    async findBranches(text) {
      const { main, tips } = await (text ? findByName(text) : findRecent())
      const everyone = text || !main || tips.some((tip) => tip.name === main.name) ? tips : [main, ...tips]

      const branches = everyone.map(({ name: branch, target }): BranchTip => {
        const { message, committedDate: committedAt, author } = target

        return {
          name: branch,
          isMain: branch === main?.name,
          title: readCommitTitle(message) ?? "",
          author: author?.name ? { name: author.name, email: author.email ?? "" } : null,
          committedAt
        }
      })

      return orderBy(branches, ["isMain", ({ committedAt }) => Date.parse(committedAt)], ["desc", "desc"]).slice(
        0,
        MOST_BRANCHES
      )
    },
    async start(path, branch): Promise<StartWorkflowResult> {
      const file = path.split("/").at(-1) ?? path

      const response = await send(`actions/workflows/${encodeURIComponent(file)}/dispatches`, {
        method: "POST",
        body: JSON.stringify({ ref: branch, return_run_details: true })
      })

      if (response.ok) {
        return readRun(startedSchema.parse(await response.json()).workflow_run_id, 1)
      }

      if (response.status === NOT_FOUND) {
        return refuse(`${repository} has no ${path} on its main branch.`)
      }

      if (response.status !== FORBIDDEN && response.status !== UNPROCESSABLE) {
        await checkAnswer(response)
      }

      const message = await describeAnswer(response)

      if (lacksPermission(message)) {
        return { kind: "notAllowed" }
      }

      if (NO_TRIGGER.test(message)) {
        return { kind: "noTrigger" }
      }

      if (TURNED_OFF.test(message)) {
        return refuse("Refracto’s workflow is turned off on GitHub.")
      }

      if (NO_BRANCH.test(message)) {
        return refuse(`${repository} has no branch ${branch} anymore.`)
      }

      throw new Error(message)
    },
    async startAgain(runId) {
      const workflowRun = findWorkflowRun(runId)

      if (workflowRun === null) {
        return refuse("This run didn’t come from GitHub, so it can’t start again from here.")
      }

      const before = await send(`actions/runs/${workflowRun}`)

      if (before.status === NOT_FOUND) {
        return refuse("GitHub doesn’t have this run anymore.")
      }

      // Without its permission, Refracto may not even look at a run of a private repository.
      if (before.status === FORBIDDEN) {
        const message = await describeAnswer(before)

        if (lacksPermission(message)) {
          return { kind: "notAllowed" }
        }

        throw new Error(message)
      }

      await checkAnswer(before)
      const { run_attempt: attempt, status } = runSchema.parse(await before.json())

      if (status !== "completed") {
        return refuse(STILL_GOING_MESSAGE)
      }

      const response = await send(`actions/runs/${workflowRun}/rerun`, { method: "POST" })

      if (response.ok) {
        return readRun(workflowRun, attempt + 1)
      }

      if (response.status !== FORBIDDEN) {
        await checkAnswer(response)
      }

      const message = await describeAnswer(response)

      if (lacksPermission(message)) {
        return { kind: "notAllowed" }
      }

      if (STILL_GOING.test(message)) {
        return refuse(STILL_GOING_MESSAGE)
      }

      if (TOO_OLD.test(message)) {
        return refuse("This run is more than a month old, so GitHub can’t start it again.")
      }

      throw new Error(message)
    }
  }
}
