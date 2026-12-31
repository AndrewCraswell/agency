import path from "node:path"
import type { BaselineChange, BaselineManifest } from "../contracts/baselines.ts"
import type { BranchFile, BranchFiles } from "../contracts/branchFiles.ts"
import { parseKey } from "../contracts/captureMode.ts"
import type { BaselineStore } from "../contracts/recordStore.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"
import { isForkBranch } from "../forkBranch.ts"
import { plural } from "../plural.ts"
import {
  changeBrowserFiles,
  readBrowserBaselines,
  groupByFile,
  joinManifests,
  nameComponentFiles
} from "./componentFiles.ts"
import { parseManifest, pickPreviousManifests } from "./manifests.ts"

/** How often to start again when someone else commits to the same branch. */
const ATTEMPTS = 5

/** How many changes to work on at once, so that a large approval needs no more memory than a small one. */
const CHANGES_AT_ONCE = 2000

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

      return commit === null ? null : readBrowserBaselines(environment, (id) => readManifest(commit, id, keys))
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
      for (let attempt = 1; ; attempt += 1) {
        const summary = summarizeChanges()
        const groups = groupByFile(changes, CHANGES_AT_ONCE)[Symbol.asyncIterator]()
        const first = await groups.next()

        if (first.done) {
          return null
        }

        checkBranch(branch, mainBranch)
        const parent = await files.findNewestCommit(branch)

        if (parent === null) {
          throw new DecisionRefusedError(`The branch ${branch} no longer exists, so Refracto can’t commit to it.`)
        }

        const change = changeBrowserFiles(environment, (id) => ({
          list: () => files.list(parent, inFolder(id)),
          read: (names) =>
            files.read(
              parent,
              names.map((name) => inFolder(id, name))
            )
        }))

        const changed = await skipEmpty(
          listFiles([first.value], groups, async (group) => {
            summary.add(group)

            return (await change(group)).map(({ name, after }) => [inFolder(name), after])
          })
        )

        // The branch already has all of it, so a commit would be empty.
        if (changed === null) {
          return null
        }

        const result = await files.commit({
          branch,
          parent,
          files: changed,
          describe: () => (takesBack ? summary.describeTakingBack() : summary.describe())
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

type ChangeGroup = readonly BaselineChange[]

async function* listFiles(
  first: readonly ChangeGroup[],
  others: AsyncIterator<ChangeGroup>,
  change: (group: ChangeGroup) => Promise<readonly BranchFile[]>
): AsyncGenerator<BranchFile, void> {
  for (const group of first) {
    yield* await change(group)
  }

  for (let next = await others.next(); !next.done; next = await others.next()) {
    yield* await change(next.value)
  }
}

/** Returns the same items, or null when there are none. */
async function skipEmpty<Item>(items: AsyncGenerator<Item, void>): Promise<AsyncIterable<Item> | null> {
  const first = await items.next()

  if (first.done) {
    return null
  }

  const { value } = first

  return (async function* readAll() {
    yield value
    yield* items
  })()
}

/** Collects what the commit message says, while the changes pass by. */
function summarizeChanges() {
  /** Someone named the stories that they marked, so there are only a few. */
  const marked = new Set<string>()
  let count = 0
  let isOnlyMarks = true
  let isFlaky = false

  return {
    add(changes: readonly BaselineChange[]) {
      count += changes.length
      // One review can both approve pictures and mark a story, and then the approvals are the news.
      isOnlyMarks &&= changes.every(isMark)

      if (isOnlyMarks) {
        isFlaky = changes[0]?.to?.flaky === true
        // A key starts with the story's ID. Each mode has one of its own.
        changes.forEach(({ key }) => marked.add(parseKey(key).storyId))
      }
    },
    describeTakingBack: () => `Take back ${plural(count, "approval")} in Refracto`,
    describe() {
      if (!isOnlyMarks) {
        return `Approve ${plural(count, "change")} in Refracto`
      }

      return isFlaky
        ? `Mark ${plural(marked.size, "story", "stories")} as flaky in Refracto`
        : `Take the flaky mark off ${plural(marked.size, "story", "stories")} in Refracto`
    }
  }
}

/** Whether a change only says that a story is flaky, or that it no longer is. */
const isMark = ({ from, to }: BaselineChange): boolean =>
  to !== null && Boolean(from?.flaky) !== Boolean(to.flaky) && (from?.image ?? null) === to.image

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
