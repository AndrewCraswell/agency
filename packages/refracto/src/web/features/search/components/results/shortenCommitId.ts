import { splitWords } from "../../../../../review/search/rankMatch.ts"

/** As long as git and GitHub show them. */
const SHORT_ID = 7

/** Shortens a commit's ID, but keeps everything that someone typed of it. */
export function shortenCommitId(id: string, text: string): string {
  const typed = splitWords(text).filter((word) => id.startsWith(word))

  return id.slice(0, Math.max(SHORT_ID, ...typed.map(({ length }) => length)))
}
