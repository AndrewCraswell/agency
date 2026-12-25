import { useState } from "react"
import type { Point, Size } from "./Stage.utils.ts"

const LARGEST_LENS = 264

/** The share of a small pane that the lens can take. */
const PANE_SHARE = 0.7
const START_ENLARGEMENT = 2.5
const LEAST_ENLARGEMENT = 1.25

/** A whole page is shown far below its own size. The lens shows it at least this large. */
const SMALLEST_SCALE = 1.5
const LARGEST_SCALE = 16
const WHEEL_SPEED = 0.002

export interface Lens {
  /** Where the pointer is in its pane, in pixels. Null while it is somewhere else. */
  point: Point | null
  /** The scale at which the lens shows the pictures. */
  scale: number
  move: (point: Point | null) => void
  /** Makes the lens stronger or weaker, by how far the wheel turned. */
  turn: (wheel: number) => void
  sizeIn: (pane: Size) => number
}

/** The magnifier. It follows the pointer, and shows pictures larger than the pane does. */
export function useLens(paneScale: number): Lens {
  const [point, setPoint] = useState<Point | null>(null)
  const [enlargement, setEnlargement] = useState(START_ENLARGEMENT)

  const limit = (scale: number) =>
    Math.min(LARGEST_SCALE, Math.max(SMALLEST_SCALE, paneScale * LEAST_ENLARGEMENT, scale))

  const scale = limit(paneScale * enlargement)

  return {
    point,
    scale,
    move: setPoint,
    turn: (wheel) => setEnlargement(limit(scale * Math.exp(-wheel * WHEEL_SPEED)) / paneScale),
    sizeIn: ({ width, height }) => Math.round(Math.min(LARGEST_LENS, width * PANE_SHARE, height * PANE_SHARE))
  }
}
