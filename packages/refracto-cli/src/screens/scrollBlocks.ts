export interface ShownBlocks<Line> {
  /** The lines to show. Null is the empty line between two blocks. */
  lines: readonly (Line | null)[]
  /** Whole blocks that are out of sight. */
  before: number
  after: number
  /** Where to go from here, counted in lines. Null at that end. */
  up: number | null
  down: number | null
}

/**
 * Shows blocks of lines with an empty line between them, from the line `first` on. A block that doesn't fit below the
 * others waits for the next turn, and one that is taller than the room takes several turns, so every line can be seen.
 */
export function scrollBlocks<Line>(
  blocks: readonly (readonly Line[])[],
  first: number,
  rows: number
): ShownBlocks<Line> {
  const room = Math.max(1, rows)
  const lines = blocks.flatMap((block, index): (Line | null)[] => [...(index === 0 ? [] : [null]), ...block])
  let nextStart = 0

  const places = blocks.map(({ length }) => {
    const start = nextStart
    nextStart += length + 1

    return { start, end: start + length }
  })

  // The window can be wider by now, with fewer lines.
  const top = Math.max(0, Math.min(first, lines.length - 1))
  const index = places.findLastIndex(({ start }) => start <= top)
  const current = places[index]

  if (!current) {
    return { lines: [], before: 0, after: 0, up: null, down: null }
  }

  const bottom = top + room
  const fitting = places.filter(({ start, end }) => start > top && end <= bottom)
  const shownEnd = Math.min(bottom, Math.max(current.end, ...fitting.map(({ end }) => end)))

  return {
    lines: lines.slice(top, shownEnd),
    before: index,
    after: places.filter(({ start }) => start >= shownEnd).length,
    up: findPlaceAbove(places, index, top, room),
    down: findPlaceBelow(places, index, shownEnd)
  }
}

interface Place {
  start: number
  end: number
}

function findPlaceAbove(places: readonly Place[], index: number, top: number, room: number): number | null {
  const { start } = places[index]!

  if (top > start) {
    return Math.max(start, top - room)
  }

  const previous = places[index - 1]

  return previous ? Math.max(previous.start, previous.end - room) : null
}

function findPlaceBelow(places: readonly Place[], index: number, shownEnd: number): number | null {
  if (places[index]!.end > shownEnd) {
    return shownEnd
  }

  return places.at(-1)!.end > shownEnd ? places[index + 1]!.start : null
}
