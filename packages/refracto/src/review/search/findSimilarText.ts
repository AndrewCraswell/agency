import { minBy, range } from "es-toolkit"
import type { Candidate } from "./listCandidates.ts"
import { splitWords } from "./rankMatch.ts"

/** With fewer letters, almost any other word is similar. */
const SHORTEST_WORD = 4

/** Up to this many letters, one mistake is the most that someone makes. */
const SHORT_WORD = 5

/** Corrects typing mistakes with the words that names have. Returns null when there is nothing similar enough. */
export async function findSimilarText(
  text: string,
  candidates: AsyncIterable<Pick<Candidate, "name">>
): Promise<string | null> {
  const known = new Set<string>()

  for await (const { name } of candidates) {
    name
      .toLowerCase()
      .match(/\p{L}+/gu)
      ?.forEach((word) => known.add(word))
  }

  const corrected = splitWords(text).map((word) => findSimilarWord(word, [...known]))

  return corrected.length > 0 && corrected.every((word) => word !== null) ? corrected.join(" ") : null
}

function findSimilarWord(word: string, known: readonly string[]): string | null {
  if (known.some((other) => other.includes(word))) {
    return word
  }

  if (word.length < SHORTEST_WORD) {
    return null
  }

  const most = word.length <= SHORT_WORD ? 1 : 2

  const similar = known.flatMap((other) => {
    const mistakes = Math.abs(other.length - word.length) <= most ? countMistakes(word, other) : Infinity

    return mistakes <= most ? [{ other, mistakes }] : []
  })

  return minBy(similar, ({ mistakes }) => mistakes)?.other ?? null
}

/** Counts the letters to add, remove, replace, or swap with the next one to get from one word to the other. */
function countMistakes(word: string, other: string): number {
  let beforeLast: number[] = []
  let last = range(other.length + 1)

  for (const [row, letter] of Array.from(word).entries()) {
    const next = [row + 1]

    for (const [column, otherLetter] of Array.from(other).entries()) {
      const isSwapped = row > 0 && column > 0 && letter === other[column - 1] && word[row - 1] === otherLetter

      next.push(
        Math.min(
          next[column]! + 1,
          last[column + 1]! + 1,
          last[column]! + (letter === otherLetter ? 0 : 1),
          isSwapped ? beforeLast[column - 1]! + 1 : Infinity
        )
      )
    }

    beforeLast = last
    last = next
  }

  return last.at(-1) ?? 0
}
