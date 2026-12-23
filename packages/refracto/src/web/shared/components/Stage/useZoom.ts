import { useState } from "react"
import type { StageLayout } from "./Stage.utils.ts"

export const ZOOM_IN = 1.25
export const ZOOM_OUT = 0.8
const SMALLEST = 0.1
const LARGEST = 8

/** What the person chose. Without a scale, the picture fits the space it has. */
interface Choice {
  scale: number | null
  x: number
  y: number
}

const FIT: Choice = { scale: null, x: 0, y: 0 }

export interface Zoom {
  scale: number
  /** How far the picture is from the middle, in pixels. */
  x: number
  y: number
  isFit: boolean
  zoomBy: (factor: number) => void
  zoomTo: (scale: number) => void
  panTo: (x: number, y: number) => void
  reset: () => void
}

/** Zooms and moves both pictures together. It starts over for every new picture. */
export function useZoom({ fit, startY }: StageLayout, pictureKey: string): Zoom {
  const [choice, setChoice] = useState(FIT)
  const [lastKey, setLastKey] = useState(pictureKey)

  if (lastKey !== pictureKey) {
    setLastKey(pictureKey)
    setChoice(FIT)
  }

  const scale = choice.scale ?? fit
  const { x } = choice
  const y = choice.scale === null ? startY : choice.y

  return {
    scale,
    x,
    y,
    isFit: choice.scale === null,
    zoomBy(factor) {
      const next = Math.max(SMALLEST, Math.min(LARGEST, scale * factor))
      setChoice({ scale: next, x: (x * next) / scale, y: (y * next) / scale })
    },
    zoomTo: (next) => setChoice({ scale: next, x: 0, y: (startY * next) / fit }),
    panTo: (nextX, nextY) => setChoice({ scale, x: nextX, y: nextY }),
    reset: () => setChoice(FIT)
  }
}
