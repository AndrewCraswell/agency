import { zip } from "es-toolkit"
import { nameKind, type ResultKind } from "./resultKind.ts"

/** Counts stories by what can be decided about them, and what was. */
export interface Tally {
  /** Each kind once. When people disagree about many stories, the same few kinds are together in many ways. */
  kinds: readonly ResultKind[]
  stories: readonly TalliedStories[]
}

/** How many stories have results of just these kinds. */
export type TalliedStories = readonly [
  /** Places in the list of kinds, in their order. */
  kinds: readonly number[],
  /** How many results there are of each. */
  results: readonly number[],
  stories: number
]

export const NO_TALLY: Tally = { kinds: [], stories: [] }

interface TallyGatherer {
  /** The order of the modes doesn't matter, so stories with the same kinds count together. */
  addStory(this: void, story: readonly ResultKind[]): void
  /** With -1, it takes the stories out again. */
  add(this: void, tally: Tally, sign?: -1 | 1): void
  finish(this: void): Tally
}

/** Adds up tallies and single stories. */
export function gatherTally(): TallyGatherer {
  const kinds: ResultKind[] = []
  const places = new Map<string, number>()
  const found = new Map<string, { kinds: readonly number[]; results: readonly number[]; stories: number }>()

  function placeOf(kind: ResultKind): number {
    const name = nameKind(kind)
    const place = places.get(name) ?? kinds.push(kind) - 1
    places.set(name, place)

    return place
  }

  function count(counted: readonly (readonly [place: number, results: number])[], stories: number): void {
    const byPlace = new Map<number, number>()
    counted.forEach(([place, results]) => byPlace.set(place, (byPlace.get(place) ?? 0) + results))
    const sorted = [...byPlace].toSorted(([one], [other]) => one - other)
    const name = sorted.map(([place]) => place).join(" ")
    const known = found.get(name)

    found.set(name, {
      kinds: sorted.map(([place]) => place),
      results: sorted.map(([, results], index) => results + (known?.results[index] ?? 0)),
      stories: stories + (known?.stories ?? 0)
    })
  }

  return {
    addStory: (story: readonly ResultKind[]) =>
      count(
        story.map((kind) => [placeOf(kind), 1]),
        1
      ),
    add(tally, sign = 1) {
      const own = tally.kinds.map(placeOf)

      tally.stories.forEach(([places, results, stories]) =>
        count(
          zip(places, results).map(([place, one]) => [own[place]!, sign * one]),
          sign * stories
        )
      )
    },
    finish() {
      const left = [...found.values()].filter(({ stories }) => stories > 0)
      const used = [...new Set(left.flatMap((group) => group.kinds))].toSorted((one, other) => one - other)
      const next = new Map(used.map((place, index) => [place, index]))

      return {
        kinds: used.map((place) => kinds[place]!),
        stories: left.map((group) => [group.kinds.map((place) => next.get(place)!), group.results, group.stories])
      }
    }
  }
}

export function joinTallies(tallies: readonly Tally[]): Tally {
  const { add, finish } = gatherTally()
  tallies.forEach((tally) => add(tally))

  return finish()
}

/** Counts stories out of a tally that has them. */
export function takeOut(tally: Tally, taken: Tally): Tally {
  const { add, finish } = gatherTally()
  add(tally)
  add(taken, -1)

  return finish()
}

/** Changes the kinds in a tally. Stories whose kinds are the same then count together. */
export const changeKinds = (tally: Tally, change: (kind: ResultKind) => ResultKind): Tally =>
  joinTallies([{ ...tally, kinds: tally.kinds.map(change) }])
