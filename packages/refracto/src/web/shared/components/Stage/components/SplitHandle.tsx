import { ArrowSwap20Regular } from "@fluentui/react-icons"
import type { KeyboardEvent, PointerEvent } from "react"
import { useSplitHandleStyles } from "./SplitHandle.styles.ts"

export interface SplitHandleProps {
  split: number
  onSplit: (split: number) => void
}

const KEY_STEP = 2
const clamp = (percent: number) => Math.max(0, Math.min(100, percent))

/** The divider between before and after. People drag it, or move it with the arrow keys. */
export function SplitHandle({ split, onSplit }: SplitHandleProps) {
  const classes = useSplitHandleStyles()

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handlePointerMove({ currentTarget, pointerId, clientX }: PointerEvent<HTMLElement>) {
    const sheet = currentTarget.parentElement?.getBoundingClientRect()

    if (sheet && currentTarget.hasPointerCapture(pointerId)) {
      onSplit(clamp((100 * (clientX - sheet.left)) / sheet.width))
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key]

    if (direction) {
      event.preventDefault()
      event.stopPropagation()
      onSplit(clamp(split + direction * KEY_STEP))
    }
  }

  return (
    <span
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The handle moves over the pictures, without a track.
      role="slider"
      tabIndex={0}
      data-custom="divider"
      aria-label="Divider between before and after"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(split)}
      className={classes.handle}
      style={{ left: `calc(${split}% - 20px)` }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onKeyDown={handleKeyDown}
    >
      <span className={classes.line} />
      <span className={classes.knob}>
        <ArrowSwap20Regular />
      </span>
    </span>
  )
}
