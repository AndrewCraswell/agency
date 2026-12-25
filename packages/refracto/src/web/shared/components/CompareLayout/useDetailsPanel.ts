import { useState } from "react"
import { useSize } from "../../hooks/useSize.ts"

/** Below this width there is no room for the list and the details at the same time. */
const NARROW = 1120

/** Below this width there is no room beside the pictures at all. */
const SMALL = 640

/** From this width on, the bar over the pictures has its full size, with a word on every decision. */
const ROOMY = 720
const LIST_WIDTH = 268
const DETAILS_WIDTH = 336

export type DetailsPanel = ReturnType<typeof useDetailsPanel>

/** Something else that takes the place of the details. */
export interface SideContent {
  isOpen: boolean
  close: () => void
}

/** Decides what fits beside the pictures. The details start hidden when they would crowd them out. */
export function useDetailsPanel(side?: SideContent) {
  const [measure, { width }] = useSize<HTMLDivElement>()
  const [choice, setChoice] = useState<boolean | null>(null)
  const isSmall = width > 0 && width < SMALL
  const isNarrow = width > 0 && width < NARROW
  const isCovered = side?.isOpen ?? false
  const isOpen = isCovered || (choice ?? !isNarrow)
  const showsList = !isSmall && !(isNarrow && isOpen)
  const room = isSmall ? width : width - (showsList ? LIST_WIDTH : 0) - (isOpen ? DETAILS_WIDTH : 0)

  return {
    /** Goes on the element around the list, the pictures, and the details. */
    measure,
    isSmall,
    /** Whether there is anything on the right. */
    isOpen,
    showsList,
    isRoomy: room > ROOMY,
    /** Hides whatever is on the right, or shows the details. */
    toggle(this: void) {
      if (isCovered) {
        side?.close()
      }

      setChoice(!isOpen)
    }
  }
}
