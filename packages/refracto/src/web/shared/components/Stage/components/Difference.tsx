import { useEffect, useRef } from "react"
import type { Box, Picture } from "../../../../../review/model.ts"
import { paintDifference } from "./paintDifference.ts"

export interface DifferenceProps {
  before: Picture
  after: Picture
  /** The part of the pictures that the sheet shows. */
  frame: Box
  sensitivity: number
}

/** Marks every pixel that differs, right in the browser. */
export function Difference({ before, after, frame, sensitivity }: DifferenceProps) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const stop = new AbortController()

    if (canvas.current) {
      void paintDifference(canvas.current, { before, after, frame, sensitivity }, stop.signal)
    }

    return () => stop.abort()
  }, [before, after, frame, sensitivity])

  return (
    <canvas
      ref={canvas}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- An `img` can't show pixels that a script paints.
      role="img"
      aria-label="Changed pixels"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    />
  )
}
