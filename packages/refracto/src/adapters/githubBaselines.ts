import { z } from "zod"
import type { BaselineManifest } from "../contracts/baselines.ts"
import type { BaselineStore } from "../contracts/recordStore.ts"
import { plural } from "../plural.ts"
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
  apiUrl?: string
}

/**
 * Reads baselines from a branch on GitHub, and commits approvals to it. The commit starts the checks of the pull request
 * again, which then pass.
 */
export function githubBaselines(options: GithubBaselinesOptions): BaselineStore {
  const { repository, folder, readToken, mainBranch = "main", apiUrl = "https://api.github.com" } = options

  async function send(
    path: string,
    { accept = "application/vnd.github+json", ...init }: RequestInit & { accept?: string } = {}
  ) {
    return fetch(`${apiUrl}/repos/${repository}/${path}`, {
      ...init,
      headers: {
        accept,
        authorization: `Bearer ${await readToken()}`,
        "user-agent": "refracto",
        "x-github-api-version": "2022-11-28"
      }
    })
  }

  const addressOf = (name = "") =>
    `contents/${[...folder.split("/"), name].filter(Boolean).map(encodeURIComponent).join("/")}`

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
            message: `Approve ${plural(changes.length, "change")} in Refracto`,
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

/** A fork's branch has its owner's name in front, such as `ada:main`. Git allows no colon in a branch's own name. */
export function isForkBranch(branch: string): boolean {
  return branch.includes(":")
}

function checkBranch(branch: string, mainBranch: string): void {
  if (isForkBranch(branch)) {
    throw new Error(
      "This pull request comes from a fork, so Refracto can’t commit the approval to it. Accept the changes on your computer, and push them to the fork."
    )
  }

  if (branch === mainBranch) {
    throw new Error("Refracto doesn’t commit to the main branch. Approve the change in a pull request.")
  }
}

async function checkAnswer(response: Response): Promise<void> {
  if (response.ok) {
    return
  }

  const { message } = z
    .object({ message: z.string() })
    .catch({ message: "no details" })
    .parse(await response.json().catch(() => null))
  throw new Error(`GitHub answered with ${response.status} (${message}).`)
}
