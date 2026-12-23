import type { CSSProperties } from "react"
import type { Box, Picture } from "../../review/model.ts"

/** How many times higher than wide a picture on a card can be. A whole long page would only be a thin line. */
const LONGEST_CARD_SHAPE = 1.4

/** Finds what to show of pictures that lie on each other: the part that their stories fill, or all of them. */
export function findFrame(pictures: readonly (Picture | null | undefined)[], showsWholePage = false): Box {
  const boxes = pictures.flatMap((picture): Box[] =>
    picture ? [(!showsWholePage && picture.content) || [0, 0, picture.width, picture.height]] : []
  )

  if (boxes.length === 0) {
    return [0, 0, 1, 1]
  }

  const left = Math.min(...boxes.map(([boxLeft]) => boxLeft))
  const top = Math.min(...boxes.map(([, boxTop]) => boxTop))

  return [
    left,
    top,
    Math.max(...boxes.map(([boxLeft, , width]) => boxLeft + width)) - left,
    Math.max(...boxes.map(([, boxTop, , height]) => boxTop + height)) - top
  ]
}

/** Finds what a card shows of pictures: all of it, or the part of a long page where the first change is. */
export function findCardFrame(pictures: readonly (Picture | null | undefined)[], areas: readonly Box[] = []): Box {
  const [left, top, width, height] = findFrame(pictures)
  const shown = Math.min(height, Math.round(width * LONGEST_CARD_SHAPE))
  const [area] = areas
  const start = area ? area[1] + (Math.min(area[3], shown) - shown) / 2 : top

  return [left, Math.round(Math.max(top, Math.min(top + height - shown, start))), width, shown]
}

/** Turns a place on a picture into the place on the part that is shown. */
export function moveInto([frameLeft, frameTop]: Box, [left, top, width, height]: Box): Box {
  return [left - frameLeft, top - frameTop, width, height]
}

/** Turns a place on the part that is shown back into the place on the picture. */
export function moveOutOf([frameLeft, frameTop]: Box, [left, top, width, height]: Box): Box {
  return [left + frameLeft, top + frameTop, width, height]
}

/** Places a line around a part of a picture, with some space between them in pixels. It grows with the picture. */
export function placeArea(area: Box, frame: Box, gap = 3): CSSProperties {
  const [left, top, width, height] = moveInto(frame, area)
  const [, , frameWidth, frameHeight] = frame

  return {
    left: `calc(${(100 * left) / frameWidth}% - ${gap}px)`,
    top: `calc(${(100 * top) / frameHeight}% - ${gap}px)`,
    width: `calc(${(100 * width) / frameWidth}% + ${2 * gap}px)`,
    height: `calc(${(100 * height) / frameHeight}% + ${2 * gap}px)`
  }
}
