import type { RunFilter, RunStore } from "../../contracts/recordStore.ts"
import type { Author, RunRecord } from "../../contracts/runRecord.ts"
import { isIncluded } from "../../runFilter.ts"
import type { RunSummary } from "../model.ts"
import type { FoundRuns, RunSearch } from "../source.ts"

type SearchedRun = Pick<RunRecord, "author" | "branch" | "commit" | "id" | "onlyStories" | "pullRequest">

/** Each run is a large file, and a Worker has little memory and time. So a search goes on in the next request. */
const MOST_READ = 30
const READ_AT_ONCE = 2

interface Runs {
  list: RunStore["listRuns"]
  describe(this: void, run: RunRecord): Promise<RunSummary>
  /** Saves which of these runs ended with their pull request, and says whether that changed any. */
  correct(this: void, runs: readonly RunSummary[]): Promise<boolean>
}

/** Finds the runs that match, the newest first, and says where to go on. */
export async function findRuns(search: RunSearch, { list, describe, correct }: Runs): Promise<FoundRuns> {
  const { limit, branch, pullRequest } = search
  const found: RunSummary[] = []
  let { before } = search

  async function read(filter: RunFilter) {
    const runs = await list(READ_AT_ONCE, filter)
    const described: RunSummary[] = []

    // This can read the newest run of the branch, so it also takes one after the other.
    for (const run of runs.filter((one) => matches(one, search))) {
      described.push(await describe(run))
    }

    return { runs, described }
  }

  for (let count = 0; count < MOST_READ; count += READ_AT_ONCE) {
    const filter: RunFilter = { before, branch, pullRequest }
    const saved = await read(filter)
    // What is saved about an old run can be from before its pull request ended.
    const isOutdated = await correct(saved.described)
    const { runs, described } = isOutdated ? await read(filter) : saved
    count += isOutdated ? READ_AT_ONCE : 0
    found.push(...described.filter(({ outcome }) => search.states?.includes(outcome) ?? true))

    // One more than needed shows that there is another page.
    if (found.length > limit) {
      return { runs: found.slice(0, limit), next: found[limit - 1]!.id }
    }

    if (runs.length < READ_AT_ONCE) {
      return { runs: found, next: null }
    }

    before = runs.at(-1)!.id
  }

  return { runs: found, next: before ?? null }
}

/** Says whether a run is one of those that someone looks for, as far as its state doesn't matter. */
export function matches(run: SearchedRun, search: Omit<RunSearch, "before" | "limit" | "states">): boolean {
  const { author, branch, commit, pullRequest } = search

  return (
    // A run of named stories is only about those, so no list has it.
    !run.onlyStories &&
    isIncluded(run, { branch, pullRequest }) &&
    (commit === undefined || run.commit.startsWith(commit)) &&
    (author === undefined || isBy(run.author, author.toLowerCase()))
  )
}

function isBy(author: Author | null, wanted: string): boolean {
  return author !== null && (author.name.toLowerCase().includes(wanted) || author.email.toLowerCase() === wanted)
}
