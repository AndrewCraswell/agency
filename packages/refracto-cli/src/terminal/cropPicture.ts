import type { Box } from "@better-apps/refracto/contracts/runRecord"
import type { Pixels } from "./scalePicture.ts"
import type { Terminal } from "./terminal.ts"

type Color = readonly [red: number, green: number, blue: number]

/** In pixels. */
export interface Size {
  width: number
  height: number
}

/** A picture that is shown at half its size or more is easy enough to read as a whole. */
const SMALLEST_SCALE = 0.5

/** How many times as large a part has to be, to be worth hiding the rest. */
const WORTH_IT = 1.5

/** What people see around a part, so that they know where it is. */
const SPACE_AROUND = 24

/** How many pixels are between a line and what it goes around. */
const LINE_DISTANCE = 4

/** How wide a line is on the screen. */
const LINE_WIDTH = 3

/** The part of a large picture that people see up close. */
export interface CloseUp {
  part: Box
  /** False when the areas are so far apart that only the largest one is in the part. */
  hasEveryArea: boolean
}

/**
 * Finds the part of a large picture to show up close, so that people can see the areas. Returns null when the whole picture
 * shows them just as well.
 */
export function findCloseUp(picture: Size, areas: readonly Box[], place: Size): CloseUp | null {
  const scale = Math.min(place.width / picture.width, place.height / picture.height)
  const [largest] = areas.toSorted(([, , ...a], [, , ...b]) => b[0] * b[1] - a[0] * a[1])

  if (!largest || scale >= SMALLEST_SCALE) {
    return null
  }

  const everything = findPart(picture, areas, place)

  if (everything) {
    return { part: everything, hasEveryArea: true }
  }

  const part = findPart(picture, [largest], place)

  return part && { part, hasEveryArea: false }
}

/** Finds the part around these areas, or null when it would be about as small as in the whole picture. */
function findPart(picture: Size, areas: readonly Box[], place: Size): Box | null {
  const scale = Math.min(place.width / picture.width, place.height / picture.height)

  return findZoom(surround(areas), place) < scale * WORTH_IT ? null : zoomIn(picture, areas, place)
}

/** Finds the part around these areas that fills the place. It is never larger than in the picture itself. */
export function zoomIn(picture: Size, areas: readonly Box[], place: Size): Box {
  const around = surround(areas)
  const { left, top, right, bottom } = around
  const zoom = findZoom(around, place)

  const width = Math.min(picture.width, Math.round(place.width / zoom))
  const height = Math.min(picture.height, Math.round(place.height / zoom))

  // The areas are in the middle, unless they are close to an edge.
  const start = (from: number, to: number, size: number, limit: number) =>
    Math.round(Math.min(Math.max(0, (from + to - size) / 2), limit - size))

  return [start(left, right, width, picture.width), start(top, bottom, height, picture.height), width, height]
}

interface Edges {
  left: number
  top: number
  right: number
  bottom: number
}

function surround(areas: readonly Box[]): Edges {
  return {
    left: Math.min(...areas.map(([start]) => start)) - SPACE_AROUND,
    top: Math.min(...areas.map(([, start]) => start)) - SPACE_AROUND,
    right: Math.max(...areas.map(([start, , width]) => start + width)) + SPACE_AROUND,
    bottom: Math.max(...areas.map(([, start, , height]) => start + height)) + SPACE_AROUND
  }
}

function findZoom({ left, top, right, bottom }: Edges, place: Size): number {
  return Math.min(1, place.width / (right - left), place.height / (bottom - top))
}

/** Cuts out a part. Outside the picture, it is empty. */
export function cropPicture(picture: Pixels, [left, top, width, height]: Box): Pixels {
  const data = new Uint8Array(width * height * 4)
  const columns = Math.min(width, picture.width - left)

  for (let row = 0; row < Math.min(height, picture.height - top) && columns > 0; row += 1) {
    const start = ((top + row) * picture.width + left) * 4
    data.set(picture.data.subarray(start, start + columns * 4), row * width * 4)
  }

  return { width, height, data }
}

/** Draws a line around each area, which stays `thickness` pixels wide. */
export function outlineAreas(picture: Pixels, areas: readonly { box: Box; color: Color }[], thickness: number): Pixels {
  const { width, height } = picture
  const data = Uint8Array.from(picture.data)

  const fill = (fromX: number, fromY: number, toX: number, toY: number, color: Color) => {
    for (let y = Math.max(0, fromY); y < Math.min(height, toY); y += 1) {
      for (let x = Math.max(0, fromX); x < Math.min(width, toX); x += 1) {
        data.set([...color, 255], (y * width + x) * 4)
      }
    }
  }

  for (const {
    box: [left, top, boxWidth, boxHeight],
    color
  } of areas) {
    const outer = LINE_DISTANCE + thickness
    const [x1, y1] = [Math.round(left - outer), Math.round(top - outer)]
    const [x2, y2] = [Math.round(left + boxWidth + outer), Math.round(top + boxHeight + outer)]
    fill(x1, y1, x2, y1 + thickness, color)
    fill(x1, y2 - thickness, x2, y2, color)
    fill(x1, y1, x1 + thickness, y2, color)
    fill(x2 - thickness, y1, x2, y2, color)
  }

  return { width, height, data }
}

/**
 * Finds out how thick a line has to be in a picture that is shown at this scale. It is as wide on the screen as in any other
 * picture. One made of blocks needs a whole block, or the line would be too faint to see.
 */
export function findLineWidth(
  scale: number,
  { character, pictures }: Pick<Terminal, "character" | "pictures">
): number {
  return Math.max(1, Math.round((pictures === "blocks" ? character.width : LINE_WIDTH) / scale))
}
