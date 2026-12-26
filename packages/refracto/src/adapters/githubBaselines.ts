import { z } from "zod"
import type { BaselineChange, BaselineManifest } from "../contracts/baselines.ts"
import type { BaselineStore } from "../contracts/recordStore.ts"
import { plural } from "../plural.ts"
import { checkAnswer, githubApi } from "./githubApi.ts"
import { changeManifest, formatManifest, parseManifest, pickPreviousManifests } from "./manifests.ts"

/** How often to start again when someone else commits to the same file. */
const ATTEMPTS = 5
const NOT_FOUND = 404

/** GitHub's answers when the file isn't the one that the change started from. */
const CONFLICTS = new Set([409, 422])

const folderSchema = z.array(z.object({ name: z.string(), sha: z.string() }))

export interface GithubBaselinesOptions {
  /** The owner and the name, such as `ada/shop`. */
  repository: string
  /** The project's folder with baselines, such as `apps/shop/.refracto/baselines`. */
  folder: string
  /** Returns the reviewer's own token, so that GitHub checks what they may do and names them in the commit. */
  readToken: () => Promise<string>
  /** Approvals never go straight to this branch. Defaults to `main`. */
  mainBranch?: string
  apiUrl?: string | undefined
}

/**
 * Reads baselines from a branch on GitHub, and commits approvals to it. The commit starts the checks of the pull request
 * again, which then pass.
 */
export function githubBaselines(options: GithubBaselinesOptions): BaselineStore {
  const { folder, mainBranch = "main" } = options
  const send = githubApi(options)

  const addressOf = (name = "") =>
    `contents/${[...folder.split("/"), name].flatMap((part) => (part ? [encodeURIComponent(part)] : [])).join("/")}`

  async function listFiles(branch: string) {
    const response = await send(`${addressOf()}?ref=${encodeURIComponent(branch)}`)

    if (response.status === NOT_FOUND) {
      return []
    }

    await checkAnswer(response)

    return folderSchema.parse(await response.json()).filter(({ name }) => name.endsWith(".json"))
  }

  async function readManifest({ name, sha }: { name: string; sha: string }): Promise<BaselineManifest> {
    // A folder's list leaves out the content, and this way there is no limit of 1 MB.
    const response = await send(`git/blobs/${sha}`, { accept: "application/vnd.github.raw+json" })
    await checkAnswer(response)

    return parseManifest(await response.text(), `${folder}/${name}`)
  }

  async function findFile(branch: string, environmentId: string) {
    const files = await listFiles(branch)

    return files.find(({ name }) => name === `${environmentId}.json`) ?? null
  }

  return {
    async loadBaselines({ branch, environment }) {
      const file = await findFile(branch, environment.id)

      return file && readManifest(file)
    },
    async findPreviousBaselines({ branch, environment }) {
      const files = await listFiles(branch)

      return pickPreviousManifests(await Promise.all(files.map(readManifest)), environment)
    },
    async updateBaselines({ branch, environment }, changes) {
      if (changes.length === 0) {
        return
      }

      checkBranch(branch, mainBranch)

      for (let attempt = 1; ; attempt += 1) {
        const file = await findFile(branch, environment.id)
        const manifest = changeManifest(file && (await readManifest(file)), environment, changes)

        const response = await send(addressOf(`${environment.id}.json`), {
          method: "PUT",
          body: JSON.stringify({
            message: describeCommit(changes),
            content: Buffer.from(formatManifest(manifest)).toString("base64"),
            branch,
            ...(file && { sha: file.sha })
          })
        })

        if (response.ok) {
          return
        }

        if (!CONFLICTS.has(response.status) || attempt === ATTEMPTS) {
          await checkAnswer(response)
        }
      }
    }
  }
}

function describeCommit(changes: readonly BaselineChange[]): string {
  const marked = changes.filter(({ from, to }) => to && Boolean(from?.flaky) !== Boolean(to.flaky))

  // One review can both approve pictures and mark a story, and then the approvals are the news.
  if (marked.length < changes.length || marked.some(({ from, to }) => (from?.image ?? null) !== to!.image)) {
    return `Approve ${plural(changes.length, "change")} in Refracto`
  }

  // A key starts with the story's ID. Each mode has one of its own.
  const stories = new Set(changes.map(({ key }) => key.split("/")[0]))

  return changes[0]?.to?.flaky
    ? `Mark ${plural(stories.size, "story", "stories")} as flaky in Refracto`
    : `Take the flaky mark off ${plural(stories.size, "story", "stories")} in Refracto`
}

/** A fork's branch has its owner's name in front, such as `ada:main`. Git allows no colon in a branch's own name. */
export function isForkBranch(branch: string): boolean {
  return branch.includes(":")
}

function checkBranch(branch: string, mainBranch: string): void {
  if (isForkBranch(branch)) {
    throw new Error(
      "This pull request comes from a fork, so Refracto can’t commit to it. Review it on your computer, and push the baselines to the fork."
    )
  }

  if (branch === mainBranch) {
    throw new Error("Refracto doesn’t commit to the main branch. Make this change in a pull request’s review.")
  }
}
