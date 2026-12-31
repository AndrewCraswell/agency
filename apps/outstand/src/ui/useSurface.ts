import { useState } from "react"

export type SurfaceVisibility = {
  open: boolean
  onOpenChangeComplete: (open: boolean) => void
}

// Routing and selection change immediately. Leave the last selection mounted
// until Base UI finishes dismissing its portal, including with reduced motion.
export function useSurface<T>(selected: T | undefined) {
  const [retained, retain] = useState(selected)

  if (selected !== undefined && selected !== retained) {
    retain(selected)
  }

  const visibility: SurfaceVisibility = {
    open: selected !== undefined,
    onOpenChangeComplete(open) {
      if (!open && selected === undefined) {
        retain(undefined)
      }
    }
  }

  return { item: selected ?? retained, visibility }
}
