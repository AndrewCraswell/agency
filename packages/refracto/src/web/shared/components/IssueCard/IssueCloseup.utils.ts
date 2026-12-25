import type { ProblemKind, Ring } from "../../../../review/model.ts"

interface Size {
  width: number
  height: number
}

const NOTE_ROOM = 46
const LABEL_ROOM = 26
const MARGIN = 16
const EDGE = 20
const LARGEST_WHOLE = 1.5
const LARGEST_CLOSE = 1.7
const ISSUE_SHARE = 0.62

/** Fits the whole picture, or moves in until the issue is easy to see. Leaves room for the note below it. */
export function frameIssue(picture: Size, rings: readonly Ring[], view: Size, kind: ProblemKind) {
  const room = kind === "order" || kind === "heading" ? 0 : NOTE_ROOM
  const labelRoom = kind === "order" ? LABEL_ROOM : 0
  const [left, top, right, bottom] = findBounds(picture, rings)
  const start = top - labelRoom

  const fit = Math.min(
    LARGEST_WHOLE,
    (view.width - EDGE * 2) / picture.width,
    (view.height - MARGIN * 2 - room) / picture.height
  )

  const close = Math.min(
    LARGEST_CLOSE,
    (view.width * ISSUE_SHARE) / (right - left),
    (view.height - room - MARGIN * 3) / (bottom - start)
  )

  const scale = Math.max(fit, close)
  const width = picture.width * scale
  const height = picture.height * scale

  return {
    scale,
    width,
    height,
    left: placeAlong(width, view.width, view.width / 2, ((left + right) / 2) * scale),
    top:
      height <= view.height - MARGIN * 2 - room
        ? (view.height - room - height) / 2 + 4
        : placeAlong(height, view.height, (view.height - room) / 2, ((start + bottom) / 2) * scale)
  }
}

function findBounds({ width, height }: Size, rings: readonly Ring[]) {
  if (rings.length === 0) {
    return [0, 0, width, height] as const
  }

  const boxes = rings.map(({ box }) => box)

  return [
    Math.min(...boxes.map(([left]) => left)),
    Math.min(...boxes.map(([, top]) => top)),
    Math.max(...boxes.map(([left, , boxWidth]) => left + boxWidth)),
    Math.max(...boxes.map(([, top, , boxHeight]) => top + boxHeight))
  ] as const
}

/** Centers a picture that fits. Otherwise moves the target to the middle, without leaving a gap at either end. */
function placeAlong(size: number, view: number, middle: number, target: number): number {
  return size <= view - MARGIN * 2 ? (view - size) / 2 : Math.min(EDGE, Math.max(view - EDGE - size, middle - target))
}
