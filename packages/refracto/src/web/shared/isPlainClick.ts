import type { MouseEvent } from "react"

/** Tells whether a click on a link is for the app. Ctrl+click and the like open new tabs, which is up to the browser. */
export function isPlainClick({ ctrlKey, metaKey, shiftKey }: MouseEvent): boolean {
  return !ctrlKey && !metaKey && !shiftKey
}
