import type { Candidate } from "./listCandidates.ts"

/** Fewer letters of a commit's ID could be the beginning of a word. */
const SHORTEST_ID = 4

/**
 * Says how well something matches a text, or null when it doesn't. The best rank is 0, for exactly this name. After that
 * come names with a word that starts with the text, other names with all of its words, and everything else.
 */
export function rankMatch({ name, details, commitId }: Omit<Candidate, "result">, text: string): number | null {
  const wanted = splitWords(text)
  const ownName = name.toLowerCase()
  const everything = [name, ...details].join("\n").toLowerCase()
  const isIdOf = (word: string) => word.length >= SHORTEST_ID && commitId?.startsWith(word)

  if (!wanted.every((word) => everything.includes(word) || isIdOf(word))) {
    return null
  }

  const phrase = wanted.join(" ")

  if (ownName === phrase) {
    return 0
  }

  if (` ${ownName.replaceAll(/[^\p{L}\p{N}]+/gu, " ")}`.includes(` ${phrase}`)) {
    return 1
  }

  return wanted.every((word) => ownName.includes(word)) ? 2 : 3
}

/** The words that all have to match, in any order. */
export function splitWords(text: string): string[] {
  return text.toLowerCase().split(/\s+/).filter(Boolean)
}
