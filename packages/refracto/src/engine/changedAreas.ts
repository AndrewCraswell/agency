import type { Box } from "../contracts/runRecord.ts"

/** Pixels are grouped in squares this wide first, which keeps the grouping fast on tall pages. */
const CELL = 8

/** More boxes than this are too many to look at one by one, so nearby ones are joined. */
const MOST_AREAS = 20

interface Bounds {
  left: number
  top: number
  right: number
  bottom: number
}

/** Draws boxes around the pixels that differ. Changes that are close together share a box. */
export function findChangedAreas(before: Uint8Array, after: Uint8Array, width: number, height: number): Box[] {
  const cells = findChangedCells(before, after, width, height)
  let distance = 2
  let areas = groupCells(cells, distance)

  while (areas.length > MOST_AREAS) {
    distance *= 2
    areas = groupCells(cells, distance)
  }

  return areas
    .toSorted((a, b) => a.top - b.top || a.left - b.left)
    .map(({ left, top, right, bottom }) => [left, top, right - left + 1, bottom - top + 1])
}

/** Finds the exact bounds of the different pixels in each square, by the square's column and row. */
function findChangedCells(before: Uint8Array, after: Uint8Array, width: number, height: number): Map<string, Bounds> {
  const cells = new Map<string, Bounds>()

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const start = (y * width + x) * 4

      const isSame =
        before[start] === after[start] &&
        before[start + 1] === after[start + 1] &&
        before[start + 2] === after[start + 2] &&
        before[start + 3] === after[start + 3]

      if (!isSame) {
        const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`
        const pixel = { left: x, top: y, right: x, bottom: y }
        cells.set(key, join(cells.get(key) ?? pixel, pixel))
      }
    }
  }

  return cells
}

/** Joins squares that are at most `distance` squares apart. */
function groupCells(cells: ReadonlyMap<string, Bounds>, distance: number): Bounds[] {
  const waiting = new Map(cells)
  const groups: Bounds[] = []

  for (const [first] of cells) {
    let bounds = waiting.get(first)

    if (!bounds) {
      continue
    }

    waiting.delete(first)
    const queue = [first]

    for (const key of queue) {
      for (const neighbor of listNeighbors(key, distance)) {
        const found = waiting.get(neighbor)

        if (found) {
          waiting.delete(neighbor)
          queue.push(neighbor)
          bounds = join(bounds, found)
        }
      }
    }

    groups.push(bounds)
  }

  return groups
}

function* listNeighbors(key: string, distance: number): Generator<string> {
  const [column = 0, row = 0] = key.split(",").map(Number)

  for (let y = row - distance; y <= row + distance; y += 1) {
    for (let x = column - distance; x <= column + distance; x += 1) {
      yield `${x},${y}`
    }
  }
}

function join(a: Bounds, b: Bounds): Bounds {
  return {
    left: Math.min(a.left, b.left),
    top: Math.min(a.top, b.top),
    right: Math.max(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom)
  }
}
