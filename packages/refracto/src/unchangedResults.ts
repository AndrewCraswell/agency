import type { RunRecord } from "./contracts/runRecord.ts"
import { plural } from "./plural.ts"

/** An empty ID means the reused results have no single commit to credit. */
export function commonCommit(previous: string | null | undefined, commit: string): string {
  return previous === undefined || previous === null || previous === commit ? commit : ""
}

/** Says how many stories the run didn't capture and why, or returns null when it captured all of them. */
export function describeUnchangedResults({ results }: Pick<RunRecord, "results">): string | null {
  const commits = results.flatMap(({ unchangedSince }) => (unchangedSince === undefined ? [] : [unchangedSince]))
  const commit = commits.reduce<string | undefined>(commonCommit, undefined)

  return commit === undefined ? null : describeUnchangedSince(commit, commits.length)
}

/** Says the same about this many results. */
export const describeUnchangedSince = (commit: string, count: number): string =>
  `${plural(count, "result comes", "results come")} from ${nameCommit(commit)}. Nothing that those stories load has changed since, so they weren't captured again.`

export function nameCommit(commit: string): string {
  const id = shortenCommit(commit)

  return id ? `commit ${id}` : "an earlier run"
}

/** Returns null outside of a git repository, where a commit has no ID. */
export function shortenCommit(commit: string): string | null {
  return /^[\da-f]{7,}$/.test(commit) ? commit.slice(0, 7) : null
}
