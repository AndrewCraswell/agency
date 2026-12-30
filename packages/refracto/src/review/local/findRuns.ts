import type { Author, RunRecord } from "../../contracts/runRecord.ts"
import { isIncluded } from "../../runFilter.ts"
import type { BriefFilter, BriefPage, BriefStore, RunBrief } from "../briefStore.ts"
import type { RunSummary } from "../model.ts"
import type { FoundRuns, RunSearch } from "../source.ts"

type SearchedRun = Pick<RunRecord, "author" | "branch" | "commit" | "id" | "onlyStories" | "pullRequest">

/** Some places have to read whole runs for this, and a Worker has little time. So a search goes on in the next request. */
const MOST_READ = 30
const READ_AT_ONCE = 10

interface Runs extends Pick<BriefStore, "find"> {
  describe(this: void, briefs: readonly RunBrief[]): Promise<readonly RunSummary[]>
  /** Saves which of these runs ended with their pull request, and says whether that changed any. */
  correct(this: void, runs: readonly RunSummary[]): Promise<boolean>
}

/** Finds the runs that match, the newest first, and says where to go on. */
export async function findRuns(search: RunSearch, { find, describe, correct }: Runs): Promise<FoundRuns> {
  const { limit, branch, pullRequest, commit, author } = search
  const found: RunSummary[] = []
  let { before } = search

  async function read(filter: BriefFilter): Promise<Pick<BriefPage, "next"> & { described: readonly RunSummary[] }> {
    const { briefs, next } = await find(READ_AT_ONCE, filter)

    return { described: await describe(briefs), next }
  }

  for (let count = 0; count < MOST_READ; count += READ_AT_ONCE) {
    const filter: BriefFilter = { before, branch, pullRequest, commit, author }
    const saved = await read(filter)
    // What is saved about an old run can be from before its pull request ended.
    const isOutdated = await correct(saved.described)
    const { described, next } = isOutdated ? await read(filter) : saved
    count += isOutdated ? READ_AT_ONCE : 0
    found.push(...described.filter(({ outcome }) => search.states?.includes(outcome) ?? true))

    // One more than needed shows that there is another page.
    if (found.length > limit) {
      return { runs: found.slice(0, limit), next: found[limit - 1]!.id }
    }

    if (next === null) {
      return { runs: found, next }
    }

    before = next
  }

  return { runs: found, next: before ?? null }
}

/** Says whether a run is one of those that someone looks for, as far as its state doesn't matter. */
export function matches(run: SearchedRun, search: BriefFilter): boolean {
  const { author, commit } = search

  return (
    // A run of named stories is only about those, so no list has it.
    !run.onlyStories &&
    isIncluded(run, search) &&
    (commit === undefined || run.commit.startsWith(commit)) &&
    (author === undefined || isBy(run.author, author.toLowerCase()))
  )
}

function isBy(author: Author | null, wanted: string): boolean {
  return author !== null && (author.name.toLowerCase().includes(wanted) || author.email.toLowerCase() === wanted)
}
