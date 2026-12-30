import { uniqBy } from "es-toolkit"
import { nameKind, type ResultKind } from "./resultKind.ts"

/** How many stories have results of just these kinds. */
export interface TalliedStories {
  kinds: readonly ResultKind[]
  /** How many results there are of each kind. */
  results: readonly number[]
  stories: number
}

export type Tally = readonly TalliedStories[]

/** Counts stories by what can be decided about them, and what was. */
export function gatherTally() {
  const found = new Map<string, { kinds: readonly ResultKind[]; results: number[]; stories: number }>()

  function add({ kinds, results, stories }: TalliedStories, sign: -1 | 1 = 1): void {
    const name = JSON.stringify(kinds)
    const known = found.get(name) ?? { kinds, results: kinds.map(() => 0), stories: 0 }
    known.stories += sign * stories
    known.results = known.results.map((count, index) => count + sign * results[index]!)
    found.set(name, known)
  }

  return {
    add,
    finish: (): Tally => [...found.values()].filter(({ stories }) => stories > 0)
  }
}

export function joinTallies(tallies: readonly Tally[]): Tally {
  const { add, finish } = gatherTally()
  tallies.flat().forEach((stories) => add(stories))

  return finish()
}

/** Counts stories out of a tally that has them. */
export function takeOut(tally: Tally, taken: Tally): Tally {
  const { add, finish } = gatherTally()
  tally.forEach((stories) => add(stories))
  taken.forEach((stories) => add(stories, -1))

  return finish()
}

/** Lists each kind once. */
export const listKindsIn = (tally: Tally): readonly ResultKind[] =>
  uniqBy(
    tally.flatMap(({ kinds }) => kinds),
    nameKind
  )

/** The order of the modes doesn't matter, so stories with the same kinds count together. */
export function tallyStory(story: readonly ResultKind[]): TalliedStories {
  const byName = Map.groupBy(story, nameKind)
  const sorted = [...byName].toSorted(([one], [other]) => (one < other ? -1 : 1))

  return {
    kinds: sorted.map(([, [kind]]) => kind!),
    results: sorted.map(([, { length }]) => length),
    stories: 1
  }
}
