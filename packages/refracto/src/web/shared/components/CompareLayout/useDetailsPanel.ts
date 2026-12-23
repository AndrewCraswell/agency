import { useState } from "react"
import { useSize } from "../../hooks/useSize.ts"

/** Below this width there is no room for the list and the details at the same time. */
const NARROW = 1120
/** Below this width there is no room beside the pictures at all. */
const SMALL = 640
/** From this width on, the bar over the pictures has its full size. */
const ROOMY = 660
const LIST_WIDTH = 268
const DETAILS_WIDTH = 336

export type DetailsPanel = ReturnType<typeof useDetailsPanel>

/** Decides what fits beside the pictures. The details start hidden when they would crowd them out. */
export function useDetailsPanel() {
  const [measure, { width }] = useSize<HTMLDivElement>()
  const [choice, setChoice] = useState<boolean | null>(null)
  const isSmall = width > 0 && width < SMALL
  const isNarrow = width > 0 && width < NARROW
  const isOpen = choice ?? !isNarrow
  const showsList = !isSmall && !(isNarrow && isOpen)
  const taken = isSmall ? 0 : (showsList ? LIST_WIDTH : 0) + (isOpen ? DETAILS_WIDTH : 0)

  return {
    /** Goes on the element around the list, the pictures, and the details. */
    measure,
    isSmall,
    isOpen,
    showsList,
    isRoomy: width - taken > ROOMY,
    open: () => setChoice(true),
    toggle: () => setChoice(!isOpen)
  }
}
