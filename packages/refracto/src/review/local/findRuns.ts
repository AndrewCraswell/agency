import type { RunFilter, RunStore } from "../../contracts/recordStore.ts"
import type { Author, RunRecord } from "../../contracts/runRecord.ts"
import { isIncluded } from "../../runFilter.ts"
import type { RunSummary } from "../model.ts"
import type { FoundRuns, RunSearch } from "../source.ts"

type SearchedRun = Pick<RunRecord, "author" | "branch" | "commit" | "id" | "onlyStories" | "pullRequest">

/** Each run is a large file, and a Worker has little memory and time. So a search goes on in the next request. */
const MOST_READ = 30
const READ_AT_ONCE = 10

interface Runs {
  list: RunStore["listRuns"]
  describe(this: void, run: RunRecord): Promise<RunSummary>
}

/** Finds the runs that match, the newest first, and says where to go on. */
export async function findRuns(search: RunSearch, { list, describe }: Runs): Promise<FoundRuns> {
  const { limit, branch, pullRequest } = search
  const found: RunSummary[] = []
  let { before } = search

  for (let read = 0; read < MOST_READ; read += READ_AT_ONCE) {
    const filter: RunFilter = { before, branch, pullRequest }
    const runs = await list(READ_AT_ONCE, filter)
    const described = await Promise.all(runs.filter((run) => matches(run, search)).map(describe))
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
