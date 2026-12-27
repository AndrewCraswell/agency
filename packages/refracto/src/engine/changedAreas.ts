import type { Box } from "../contracts/runRecord.ts"
import type { Picture } from "./pngFiles.ts"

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

/** The squares that hold a different pixel, by their number. They are counted row by row. */
interface ChangedCells {
  columns: number
  rows: number
  /** In the order of their first different pixel. */
  found: readonly number[]
  /** The exact bounds of the different pixels in each square. */
  bounds: ReadonlyMap<number, Bounds>
}

/**
 * Draws boxes around the changes in the picture of a difference, which are its pixels of one color. Changes that are close
 * together share a box.
 */
export function findChangedAreas({ data, width, height }: Picture, changeColor: readonly number[]): Box[] {
  const cells = findChangedCells(data, width, height, changeColor)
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

function findChangedCells(
  data: Uint8Array,
  width: number,
  height: number,
  changeColor: readonly number[]
): ChangedCells {
  const columns = Math.ceil(width / CELL)
  const bounds = new Map<number, Bounds>()
  const pixels = readPixels(data)
  const [change] = readPixels(Uint8Array.from([...changeColor, 255]))

  for (let y = 0; y < height; y += 1) {
    const row = y * width
    const cellRow = Math.floor(y / CELL) * columns

    for (let x = 0; x < width; x += 1) {
      if (pixels[row + x] !== change) {
        continue
      }

      const cell = cellRow + Math.floor(x / CELL)
      const known = bounds.get(cell)

      if (known) {
        known.left = Math.min(known.left, x)
        known.right = Math.max(known.right, x)
        known.bottom = y
      } else {
        bounds.set(cell, { left: x, top: y, right: x, bottom: y })
      }
    }
  }

  return { columns, rows: Math.ceil(height / CELL), found: [...bounds.keys()], bounds }
}

/** Reads each pixel as one number, which is faster to compare than four. */
function readPixels(data: Uint8Array): Uint32Array {
  // A number can only start at every fourth byte of the memory.
  const aligned = data.byteOffset % 4 === 0 ? data : data.slice()

  return new Uint32Array(aligned.buffer, aligned.byteOffset, aligned.byteLength / 4)
}

/** Joins squares that are at most `distance` squares apart. */
function groupCells({ columns, rows, found, bounds }: ChangedCells, distance: number): Bounds[] {
  const isWaiting = new Uint8Array(columns * rows)
  const groups: Bounds[] = []

  for (const cell of found) {
    isWaiting[cell] = 1
  }

  for (const first of found) {
    if (isWaiting[first] === 0) {
      continue
    }

    isWaiting[first] = 0
    const queue = [first]
    let group = bounds.get(first)!

    // The list grows while this goes through it.
    for (const cell of queue) {
      const column = cell % columns
      const row = Math.floor(cell / columns)
      const lastColumn = Math.min(column + distance, columns - 1)
      const lastRow = Math.min(row + distance, rows - 1)

      for (let y = Math.max(row - distance, 0); y <= lastRow; y += 1) {
        for (let x = Math.max(column - distance, 0); x <= lastColumn; x += 1) {
          const neighbor = y * columns + x

          if (isWaiting[neighbor] === 1) {
            isWaiting[neighbor] = 0
            queue.push(neighbor)
            group = join(group, bounds.get(neighbor)!)
          }
        }
      }
    }

    groups.push(group)
  }

  return groups
}

function join(a: Bounds, b: Bounds): Bounds {
  return {
    left: Math.min(a.left, b.left),
    top: Math.min(a.top, b.top),
    right: Math.max(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom)
  }
}
