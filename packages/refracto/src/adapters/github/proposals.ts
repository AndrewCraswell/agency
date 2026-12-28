import { z } from "zod"
import type { Proposal, ProposalResult, Proposals, PullRequestLink } from "../../contracts/proposals.ts"
import { checkAnswer, describeAnswer, githubApi, type GithubApiOptions } from "./api.ts"

const FORBIDDEN = 403
const NOT_FOUND = 404

/** GitHub's answers when it understands a change, but doesn't make it. */
const REFUSED = new Set([FORBIDDEN, 409, 422])

/** How GitHub says that its app lacks a permission. It has words of its own for workflow files. */
const APP_LACKS_PERMISSION = /not accessible by integration|without `?workflows?`? permission/i

/** How GitHub says that a rule of the repository is in the way. Older rules protect single branches. */
const RULE_REFUSES = /rule violations|protected branch|not authorized to push/i

const EXISTS = /already exists/i

const refSchema = z.object({ object: z.object({ sha: z.string() }) })
const fileSchema = z.object({ sha: z.string(), content: z.string() })
const pullRequestSchema = z.object({ title: z.string(), number: z.int(), html_url: z.string() })

/** Stops everything at the first thing that GitHub refuses for good. */
class RefusedError extends Error {
  readonly kind: "branchRefused" | "notAllowed"

  constructor(kind: "branchRefused" | "notAllowed", message: string) {
    super(message)
    this.name = "RefusedError"
    this.kind = kind
  }
}

const linkTo = ({ title, number, html_url: url }: z.infer<typeof pullRequestSchema>): PullRequestLink => ({
  title,
  number,
  url
})

const addressOf = (path: string) => path.split("/").map(encodeURIComponent).join("/")

/**
 * Opens pull requests on GitHub. Refracto's app needs to be allowed to write contents, pull requests, and, for a workflow,
 * workflows.
 */
export function githubProposals(options: GithubApiOptions): Proposals {
  const send = githubApi(options)
  const [owner] = options.repository.split("/")

  /** Sends a change. Returns null when what it adds is there already. */
  async function change<Body>(path: string, method: "POST" | "PUT", body: Body): Promise<Response | null> {
    const response = await send(path, { method, body: JSON.stringify(body) })

    if (!REFUSED.has(response.status)) {
      await checkAnswer(response)

      return response
    }

    const message = await describeAnswer(response)

    if (APP_LACKS_PERMISSION.test(message)) {
      throw new RefusedError("notAllowed", message)
    }

    if (RULE_REFUSES.test(message)) {
      throw new RefusedError("branchRefused", message)
    }

    if (EXISTS.test(message)) {
      return null
    }

    throw new Error(message)
  }

  async function findCommit(branch: string): Promise<string | null> {
    const response = await send(`git/ref/heads/${addressOf(branch)}`)

    if (response.status === NOT_FOUND) {
      return null
    }

    await checkAnswer(response)

    return refSchema.parse(await response.json()).object.sha
  }

  async function find(branch: string): Promise<PullRequestLink | null> {
    const response = await send(`pulls?state=open&head=${encodeURIComponent(`${owner}:${branch}`)}`)

    if (response.status === FORBIDDEN || response.status === NOT_FOUND) {
      return null
    }

    await checkAnswer(response)
    const [newest] = z.array(pullRequestSchema).parse(await response.json())

    return newest ? linkTo(newest) : null
  }

  async function prepareBranch({ branch, mainBranch }: Proposal): Promise<void> {
    const sha = await findCommit(mainBranch)

    if (sha === null) {
      throw new Error(`${options.repository} has no branch ${mainBranch}.`)
    }

    if ((await findCommit(branch)) === null) {
      await change("git/refs", "POST", { ref: `refs/heads/${branch}`, sha })

      return
    }

    // The branch is left over from a pull request that someone closed or merged. It only moves if no commit gets lost.
    const response = await send(`git/refs/heads/${addressOf(branch)}`, {
      method: "PATCH",
      body: JSON.stringify({ sha, force: false })
    })

    if (!REFUSED.has(response.status)) {
      await checkAnswer(response)
    }
  }

  async function saveFile({ branch, path, write, title }: Proposal): Promise<void> {
    const response = await send(`contents/${addressOf(path)}?ref=${encodeURIComponent(branch)}`)
    const isNew = response.status === NOT_FOUND

    if (!isNew) {
      await checkAnswer(response)
    }

    const before = isNew ? null : fileSchema.parse(await response.json())

    const existing = before && Buffer.from(before.content, "base64").toString("utf8")
    const text = write(existing)

    if (existing === text) {
      return
    }

    await change(`contents/${addressOf(path)}`, "PUT", {
      message: title,
      content: Buffer.from(text).toString("base64"),
      branch,
      ...(before && { sha: before.sha })
    })
  }

  async function openNew({ branch, mainBranch, title, description }: Proposal): Promise<PullRequestLink> {
    const response = await change("pulls", "POST", { title, body: description, head: branch, base: mainBranch })
    // Someone else can have been faster.
    const pullRequest = response ? linkTo(pullRequestSchema.parse(await response.json())) : await find(branch)

    if (!pullRequest) {
      throw new Error(`GitHub has a pull request for ${branch}, but doesn't show it.`)
    }

    return pullRequest
  }

  async function open(proposal: Proposal): Promise<PullRequestLink> {
    const existing = await find(proposal.branch)

    if (!existing) {
      await prepareBranch(proposal)
    }

    await saveFile(proposal)

    return existing ?? openNew(proposal)
  }

  return {
    find,
    async open(proposal): Promise<ProposalResult> {
      try {
        return { kind: "opened", pullRequest: await open(proposal) }
      } catch (error) {
        if (error instanceof RefusedError) {
          return { kind: error.kind }
        }

        throw error
      }
    }
  }
}
