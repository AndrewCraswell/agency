import type { StoryResult } from "../../contracts/runRecord.ts"
import type { Box, Picture } from "../model.ts"

interface Size {
  width: number
  height: number
}

/** Empty space around the content, so that shadows and outlines aren't cut off. */
const MARGIN = 24

/** The smallest part to show, so that one icon doesn't fill a whole card. */
const SMALLEST: Size = { width: 200, height: 112 }

/** How many times wider than high, or higher than wide, the part can be. */
const LARGEST_RATIO = 3

/** From this share of the page on, cutting the rest off isn't worth it. */
const NEARLY_ALL = 0.85

/**
 * Picks the part of a screenshot to show: what the story draws on and everything that changed. Returns nothing when
 * that is about the whole page.
 */
export function frameContent(content: Box | null, areas: readonly Box[], page: Size): Box | undefined {
  const boxes = content ? [content, ...areas] : areas

  if (boxes.length === 0) {
    return undefined
  }

  const left = Math.min(...boxes.map(([boxLeft]) => boxLeft)) - MARGIN
  const top = Math.min(...boxes.map(([, boxTop]) => boxTop)) - MARGIN
  const right = Math.max(...boxes.map(([boxLeft, , width]) => boxLeft + width)) + MARGIN
  const bottom = Math.max(...boxes.map(([, boxTop, , height]) => boxTop + height)) + MARGIN
  const width = Math.max(right - left, SMALLEST.width, (bottom - top) / LARGEST_RATIO)
  const height = Math.max(bottom - top, SMALLEST.height, (right - left) / LARGEST_RATIO)

  if (width >= page.width * NEARLY_ALL && height >= page.height * NEARLY_ALL) {
    return undefined
  }

  const [frameLeft, frameWidth] = placeAlong((left + right) / 2, width, page.width)
  const [frameTop, frameHeight] = placeAlong((top + bottom) / 2, height, page.height)

  return [frameLeft, frameTop, frameWidth, frameHeight]
}

/** Finds what a story draws on. A story that is gone has no new picture, so nobody knows. */
export function findContent({ outcome }: StoryResult): Box | null {
  return outcome.status === "removed" ? null : outcome.content
}

/** Says which part of a story's picture to show. The boxes have to stay in view. */
export function framePicture(picture: Picture, result: StoryResult, boxes: readonly Box[]): Picture {
  return { ...picture, content: frameContent(findContent(result), boxes, picture) }
}

/** Centers a part on its content, and moves it back onto the page where it sticks out. */
function placeAlong(middle: number, length: number, pageLength: number): [start: number, length: number] {
  const shown = Math.min(Math.round(length), pageLength)
  const start = Math.round(middle - shown / 2)

  return [Math.max(0, Math.min(pageLength - shown, start)), shown]
}
