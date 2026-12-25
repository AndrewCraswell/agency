import { mergeClasses } from "@fluentui/react-components"
import { useRef, useState, type PointerEvent } from "react"
import type { Box, NamedPart } from "../../../../../review/model.ts"
import { Pin } from "../../Pin/Pin.tsx"
import type { Spot, StagePlace } from "../Stage.types.ts"
import type { Size } from "../Stage.utils.ts"
import { useCommentPinsStyles } from "./CommentPins.styles.ts"
import { findPart, PIN_SIZE, spanArea, toPixels } from "./CommentPins.utils.ts"
import { PartBox } from "./PartBox.tsx"

export interface PlacingSurfaceProps {
  parts: readonly NamedPart[]
  writer: string
  sheet: Size
  scale: number
  onPlace: (place: StagePlace) => void
}

/** From this many pixels on, people are drawing instead of clicking. */
const SMALLEST_AREA = 10

/**
 * Lies over a picture while someone chooses what to comment on: one click for a spot, or a drag for an area. Until then,
 * the pointer is the pin that they are about to place.
 */
export function PlacingSurface({ parts, writer, sheet, scale, onPlace }: PlacingSurfaceProps) {
  const classes = useCommentPinsStyles()
  const start = useRef<Spot | null>(null)
  const [pointer, setPointer] = useState<Spot | null>(null)
  const [area, setArea] = useState<Box | null>(null)
  const part = pointer && !area ? findPart(parts, pointer, sheet) : null

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    if (event.button === 0) {
      start.current = findSpot(event)
      event.currentTarget.setPointerCapture(event.pointerId)
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    const spot = findSpot(event)
    const from = start.current
    setPointer(spot)

    if (
      from &&
      Math.hypot((spot.x - from.x) * sheet.width * scale, (spot.y - from.y) * sheet.height * scale) > SMALLEST_AREA
    ) {
      setArea(spanArea(from, spot))
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLElement>) {
    if (!start.current) {
      return
    }

    const spot = findSpot(event)

    const place: StagePlace = area
      ? { x: area[0] + area[2], y: area[1], area, part: null }
      : { ...spot, area: null, part: findPart(parts, spot, sheet)?.name ?? null }

    start.current = null
    setArea(null)
    // The click itself comes after this, and the new box would take it for a click beside it.
    setTimeout(() => onPlace(place))
  }

  return (
    <>
      <span
        role="presentation"
        className={mergeClasses(classes.surface, pointer !== null && !area && classes.pointing)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          start.current = null
          setArea(null)
        }}
        onPointerLeave={() => setPointer(null)}
      />
      {pointer && !area && (
        <span
          className={classes.pointer}
          style={{ left: pointer.x * sheet.width * scale, top: pointer.y * sheet.height * scale - PIN_SIZE }}
        >
          <Pin conversations={[]} writer={writer} />
        </span>
      )}
      {part && <PartBox box={part.box} scale={scale} name={part.name} />}
      {area && <PartBox isDashed box={toPixels(area, sheet)} scale={scale} />}
    </>
  )
}

function findSpot({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>): Spot {
  const { left, top, width, height } = currentTarget.getBoundingClientRect()

  return { x: (clientX - left) / width, y: (clientY - top) / height }
}
