import type { BaselineChange, BaselineManifest } from "../contracts/baselines.ts"
import type { BranchFile, BranchFiles } from "../contracts/branchFiles.ts"
import type { BaselineStore } from "../contracts/recordStore.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"
import { isForkBranch } from "../forkBranch.ts"
import { plural } from "../plural.ts"
import { changeManifest, formatManifest, parseManifest, pickPreviousManifests } from "./manifests.ts"

/** How often to start again when someone else commits to the same file. */
const ATTEMPTS = 5

export interface GitBaselinesOptions {
  /** The project's folder with baselines, such as `apps/shop/.refracto/baselines`. */
  folder: string
  /** Approvals never go straight to this branch. Defaults to `main`. */
  mainBranch?: string
}

/**
 * Reads baselines from a branch, and commits approvals to it. The commit starts the checks of the pull request again,
 * which then pass. `files` reaches the host where the repository lives.
 */
export function gitBaselines(files: BranchFiles, { folder, mainBranch = "main" }: GitBaselinesOptions): BaselineStore {
  const pathOf = (environmentId: string) => `${folder}/${environmentId}.json`

  async function listManifests(branch: string): Promise<readonly BranchFile[]> {
    const listed = await files.list(branch, folder)

    return listed.filter(({ path }) => path.endsWith(".json"))
  }

  async function readManifest(file: BranchFile): Promise<BaselineManifest> {
    return parseManifest(await files.read(file), file.path)
  }

  async function findFile(branch: string, environmentId: string): Promise<BranchFile | null> {
    const listed = await listManifests(branch)

    return listed.find(({ path }) => path === pathOf(environmentId)) ?? null
  }

  return {
    async loadBaselines({ branch, environment }) {
      const file = await findFile(branch, environment.id)

      return file && readManifest(file)
    },
    async findPreviousBaselines({ branch, environment }) {
      const listed = await listManifests(branch)

      return pickPreviousManifests(await Promise.all(listed.map(readManifest)), environment)
    },
    findNewestCommit: ({ branch }) => files.findNewestCommit(branch),
    async updateBaselines({ branch, environment }, changes, { takesBack = false } = {}) {
      if (changes.length === 0) {
        return null
      }

      checkBranch(branch, mainBranch)

      for (let attempt = 1; ; attempt += 1) {
        const file = await findFile(branch, environment.id)
        const manifest = changeManifest(file && (await readManifest(file)), environment, changes)

        const result = await files.commit({
          branch,
          path: pathOf(environment.id),
          text: formatManifest(manifest),
          message: takesBack ? `Take back ${plural(changes.length, "approval")} in Refracto` : describeCommit(changes),
          replaces: file && file.version
        })

        if (result.isSaved) {
          return result.commit
        }

        if (attempt === ATTEMPTS) {
          throw new DecisionRefusedError(result.reason)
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

function checkBranch(branch: string, mainBranch: string): void {
  if (isForkBranch(branch)) {
    throw new DecisionRefusedError(
      "This pull request comes from a fork, so Refracto can’t commit to it. Review it on your computer, and push the baselines to the fork."
    )
  }

  if (branch === mainBranch) {
    throw new DecisionRefusedError(
      "Refracto doesn’t commit to the main branch. Make this change in a pull request’s review."
    )
  }
}
