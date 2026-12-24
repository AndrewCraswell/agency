import type { BuiltInStabilizer } from "./builtIn.ts"

/** Hides the blinking text cursor. Playwright does that itself, also inside iframes. */
export const textCursor: BuiltInStabilizer = { screenshot: { caret: "hide" } }
