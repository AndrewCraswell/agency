import type { BuiltInStabilizer } from "./builtIn.ts"

/** Hides the blinking text cursor, also inside iframes. */
export const textCursor: BuiltInStabilizer = { screenshot: { caret: "hide" } }
