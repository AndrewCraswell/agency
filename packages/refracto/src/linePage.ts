import type { LinePage, ResultKind, SavedLine, StoryLine, Tally } from "./contracts/runLines.ts"
import { nameKind } from "./resultKind.ts"
import { gatherTally } from "./storyTally.ts"

/** Names each kind once, because thousands of stories can be of the same one. */
export function startLinePage() {
  const places = new Map<string, number>()
  const kinds: ResultKind[] = []
  const lines: SavedLine[] = []

  function placeOf(kind: ResultKind): number {
    const name = nameKind(kind)
    const place = places.get(name) ?? kinds.push(kind) - 1
    places.set(name, place)

    return place
  }

  return {
    get count() {
      return lines.length
    },
    add(line: StoryLine, shots: readonly (readonly [mode: string, kind: ResultKind])[]) {
      lines.push({ ...line, shots: shots.map(([mode, kind]) => [mode, placeOf(kind)]) })
    },
    finish: (): LinePage => ({ kinds, lines })
  }
}

/** Counts the stories on a page of lines. */
export function tallyLines({ kinds, lines }: LinePage): Tally {
  const { addStory, finish } = gatherTally()
  lines.forEach(({ shots }) => addStory(shots.map(([, kind]) => kinds[kind]!)))

  return finish()
}
