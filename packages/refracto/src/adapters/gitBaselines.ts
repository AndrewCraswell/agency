import path from "node:path"
import type { BaselineChange, BaselineManifest } from "../contracts/baselines.ts"
import type { BranchFiles } from "../contracts/branchFiles.ts"
import type { BaselineStore } from "../contracts/recordStore.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"
import { isForkBranch } from "../forkBranch.ts"
import { plural } from "../plural.ts"
import { changeComponentFiles, joinManifests, nameComponentFiles } from "./componentFiles.ts"
import { parseManifest, pickPreviousManifests } from "./manifests.ts"

/** How often to start again when someone else commits to the same branch. */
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
  const inFolder = (...parts: string[]) => path.posix.join(folder, ...parts)

  /** Reads what one environment has for these keys, or everything without them. */
  async function readManifest(
    commit: string,
    environmentId: string,
    keys: readonly string[] | undefined
  ): Promise<BaselineManifest | null> {
    const names = keys
      ? nameComponentFiles(keys)
      : (await files.list(commit, inFolder(environmentId))).filter((name) => name.endsWith(".json"))

    const paths = names.map((name) => inFolder(environmentId, name))
    const texts = await files.read(commit, paths)

    return joinManifests(texts.flatMap((text, index) => (text === null ? [] : [parseManifest(text, paths[index]!)])))
  }

  return {
    async loadBaselines({ branch, environment }, keys) {
      const commit = await files.findNewestCommit(branch)

      return commit === null ? null : readManifest(commit, environment.id, keys)
    },
    async findPreviousBaselines({ branch, environment }, keys) {
      const commit = await files.findNewestCommit(branch)
      const names = commit === null ? [] : await files.list(commit, folder)

      const manifests = await Promise.all(
        names.filter((name) => name !== environment.id).map((name) => readManifest(commit!, name, keys))
      )

      return pickPreviousManifests(
        manifests.filter((manifest) => manifest !== null),
        environment
      )
    },
    findNewestCommit: ({ branch }) => files.findNewestCommit(branch),
    async updateBaselines({ branch, environment }, changes, { takesBack = false } = {}) {
      if (changes.length === 0) {
        return null
      }

      checkBranch(branch, mainBranch)

      for (let attempt = 1; ; attempt += 1) {
        const parent = await files.findNewestCommit(branch)

        if (parent === null) {
          throw new DecisionRefusedError(`The branch ${branch} no longer exists, so Refracto can’t commit to it.`)
        }

        const changed = await changeComponentFiles(environment, changes, {
          list: () => files.list(parent, inFolder(environment.id)),
          read: (names) =>
            files.read(
              parent,
              names.map((name) => inFolder(environment.id, name))
            )
        })

        // The branch already has all of it, so a commit would be empty.
        if (changed.length === 0) {
          return null
        }

        const result = await files.commit({
          branch,
          parent,
          files: new Map(changed.map(({ name, after }) => [inFolder(environment.id, name), after])),
          message: takesBack ? `Take back ${plural(changes.length, "approval")} in Refracto` : describeCommit(changes)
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
