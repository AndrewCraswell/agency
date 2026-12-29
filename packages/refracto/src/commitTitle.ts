/** What GitHub calls the commit when it merges a pull request. The pull request's own title comes after it. */
const MERGE = /^Merge pull request #\d+ from \S+$/

/** Reads what a commit is about. A merged pull request says that in its title, and not in the first line of the commit. */
export function readCommitTitle(message: string): string | null {
  const [first, second] = message.split("\n").flatMap((line) => line.trim() || [])

  return (first && MERGE.test(first) ? second : null) ?? first ?? null
}
