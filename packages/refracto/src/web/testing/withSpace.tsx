import type { ComponentType, CSSProperties } from "react"

/** Gives a part of a page about the room it has in the app. */
export function withSpace(space: CSSProperties) {
  return function Space(Story: ComponentType) {
    return (
      <div style={{ padding: 24, boxSizing: "border-box", ...space }}>
        <Story />
      </div>
    )
  }
}
