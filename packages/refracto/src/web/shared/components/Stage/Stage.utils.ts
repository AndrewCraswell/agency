import type { Box } from "../../../../review/model.ts"
import type { StageMode } from "./Stage.types.ts"

/** Space above a picture for its label, in pixels. */
const TOP = 60
const SIDE = 28
const LABEL_SPACE = 26
const BAR_SPACE = 64

/** On phones the bar has two rows. */
const TALL_BAR_SPACE = 108

/** Stack the pictures only when that makes them clearly larger. */
const STACKING_GAIN = 1.08
const LARGEST_FIT = 3
const NOTE_GAP = 24

/** How much of the free height a note can take from the picture. */
const LARGEST_NOTE = 0.5
const SMALLEST_FIT = 0.05

/** From this shape on, a whole page would be too small to read. It fills the width instead, and people move along it. */
const LONG_PAGE_RATIO = 3

export interface Size {
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

/** Where the pictures go. */
export interface StageLayout {
  /** The size of the sheet, large enough for both pictures. */
  sheet: Size
  pane: Size
  /** The pictures are above each other instead of side by side. */
  isStacked: boolean
  /** The scale at which a whole sheet fits its pane, or the width of a long page does. */
  fit: number
  /** How far down a sheet at that scale starts, in pixels. Negative is further up. */
  startY: number
  /** The middle of the free space in a pane. */
  center: Point
  /** Where a note below the picture starts, and how high it can be. */
  note: { top: number; mostHeight: number }
}

export function layOut(
  stage: Size,
  sheet: Size,
  mode: StageMode,
  hasTallBar: boolean,
  /** Where to start on a long page. */
  firstArea?: Box,
  /** The height of a note below the picture, or 0 without one. */
  noteHeight = 0
): StageLayout {
  const isLong = sheet.height > sheet.width * LONG_PAGE_RATIO
  const barSpace = hasTallBar ? TALL_BAR_SPACE : BAR_SPACE
  const bottom = barSpace + SIDE
  const half = (stage.height - barSpace) / 2
  const fitBeside = Math.min((stage.width / 2 - SIDE * 1.5) / sheet.width, (stage.height - TOP - bottom) / sheet.height)
  const fitStacked = Math.min((stage.width - SIDE * 2) / sheet.width, (half - TOP - LABEL_SPACE) / sheet.height)
  const isStacked = mode === "side" && !isLong && fitStacked > fitBeside * STACKING_GAIN

  const pane = {
    width: mode === "side" && !isStacked ? stage.width / 2 : stage.width,
    height: isStacked ? half : stage.height
  }

  const freeHeight = isStacked ? pane.height - TOP - LABEL_SPACE : stage.height - TOP - bottom
  // Browsers round a measured height, and a note that is a little too short would scroll.
  const noteRoom = noteHeight > 0 ? Math.min(noteHeight + 1, freeHeight * LARGEST_NOTE) + NOTE_GAP : 0
  const free = { width: pane.width - SIDE * 1.7, height: freeHeight - noteRoom }

  const fitWidth = free.width / sheet.width
  const fit = isLong ? Math.min(1, fitWidth) : Math.min(LARGEST_FIT, fitWidth, free.height / sheet.height)

  // A note stays close to its picture, so both start at the top.
  const pictureHeight = noteHeight > 0 ? Math.min(free.height, sheet.height * fit) : free.height
  const noteTop = TOP + pictureHeight + NOTE_GAP

  return {
    sheet,
    pane,
    isStacked,
    fit: Math.max(SMALLEST_FIT, fit),
    startY: isLong ? findStart(sheet, fit, free.height, firstArea) : 0,
    center: { x: pane.width / 2, y: TOP + pictureHeight / 2 },
    note: { top: noteTop, mostHeight: stage.height - bottom - noteTop }
  }
}

/** Starts a long page at its first change, or at the top. */
function findStart(sheet: Size, scale: number, freeHeight: number, area?: Box): number {
  const top = Math.max(0, (sheet.height * scale - freeHeight) / 2)

  if (!area) {
    return top
  }

  const middle = area[1] + Math.min(area[3], freeHeight / scale) / 2

  return Math.max(-top, Math.min(top, (sheet.height / 2 - middle) * scale))
}
