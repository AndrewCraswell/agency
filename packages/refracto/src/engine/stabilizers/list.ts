import type { Stabilizer } from "../../contracts/stabilizer.ts"
import { animations } from "./animations.ts"
import type { BuiltInStabilizer } from "./builtIn.ts"
import { dates } from "./dates.ts"
import { fonts } from "./fonts.ts"
import { ids } from "./ids.ts"
import { images } from "./images.ts"
import { randomness } from "./randomness.ts"
import { redraw } from "./redraw.ts"
import { textCursor } from "./textCursor.ts"
import { videos } from "./videos.ts"

/**
 * Everything that makes a picture repeatable. To add or remove a stabilizer, change its line here. In each moment, they
 * run in this order, and each one waits for the one before it.
 */
export function listStabilizers(
  own: Readonly<Record<string, Stabilizer>> = {}
): Readonly<Record<string, BuiltInStabilizer>> {
  return {
    dates,
    randomness,
    ids,
    // Before the three that load files, because a component can show more of them once an animation has ended.
    animations,
    fonts,
    images,
    videos,
    textCursor,
    // A project's own come after the fixed date, numbers, and IDs, so that they get those too.
    ...own,
    // Last, because it draws the page again with everything that the others have changed.
    redraw
  }
}

export function isBuiltIn(name: string): boolean {
  return Object.hasOwn(listStabilizers(), name)
}
