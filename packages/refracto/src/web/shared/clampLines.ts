import type { GriffelStyle } from "@fluentui/react-components"

/** Ends text with an ellipsis after a number of lines, for a card whose height doesn't grow with its words. */
export function clampLines(count: number): GriffelStyle {
  return {
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: count,
    overflow: "hidden",
    // Otherwise a column that is short of room cuts through the last line.
    flexShrink: 0
  }
}
