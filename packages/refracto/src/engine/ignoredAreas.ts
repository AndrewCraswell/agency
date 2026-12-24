import type { Box } from "../contracts/runRecord.ts"

/** Enough to mark something in every row of a long table. */
export const MOST_IGNORED_AREAS = 100

/** Rounds areas to whole pixels, and leaves out those inside another one. */
export function tidyAreas(found: readonly Box[]): Box[] {
  const whole = found.map(([x, y, width, height]): Box => {
    const left = Math.floor(x)
    const top = Math.floor(y)

    return [left, top, Math.ceil(x + width) - left, Math.ceil(y + height) - top]
  })

  return dropInner(whole).toSorted((a, b) => a[1] - b[1] || a[0] - b[0])
}

/** Joins areas that are close together until there are few enough to save. */
export function limitAreas(areas: readonly Box[]): readonly Box[] {
  let limited = areas

  for (let distance = 16; limited.length > MOST_IGNORED_AREAS; distance *= 2) {
    const groups = Map.groupBy(limited, ([x, y]) => `${Math.floor(x / distance)},${Math.floor(y / distance)}`)
    limited = tidyAreas([...groups.values()].map((group) => group.reduce(joinAreas)))
  }

  return limited
}

function dropInner(areas: readonly Box[]): Box[] {
  const largestFirst = areas.toSorted((a, b) => b[2] * b[3] - a[2] * a[3])
  const kept: Box[] = []

  for (const area of largestFirst) {
    if (!kept.some((other) => isInside(area, other))) {
      kept.push(area)
    }
  }

  return kept
}

function isInside([x, y, width, height]: Box, [outerX, outerY, outerWidth, outerHeight]: Box): boolean {
  return x >= outerX && y >= outerY && x + width <= outerX + outerWidth && y + height <= outerY + outerHeight
}

function joinAreas(a: Box, b: Box): Box {
  const left = Math.min(a[0], b[0])
  const top = Math.min(a[1], b[1])

  return [left, top, Math.max(a[0] + a[2], b[0] + b[2]) - left, Math.max(a[1] + a[3], b[1] + b[3]) - top]
}
