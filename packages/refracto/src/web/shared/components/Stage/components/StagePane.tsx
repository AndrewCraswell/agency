import { mergeClasses } from "@fluentui/react-components"
import { useRef, useState, type PointerEvent, type ReactNode } from "react"
import type { Spot, StageTool } from "../Stage.types.ts"
import type { StageLayout } from "../Stage.utils.ts"
import type { Zoom } from "../useZoom.ts"
import { useStagePaneStyles } from "./StagePane.styles.ts"

export interface StagePaneProps {
  layout: StageLayout
  zoom: Zoom
  height: number
  background: string
  tool: StageTool | null
  canComment: boolean
  isAnimated: boolean
  tags: ReactNode
  /** What the sheet shows. It is cut off at the sheet's round corners. */
  picture: ReactNode
  /** What lies on the sheet, and can stick out. */
  children: ReactNode
  onLens: (spot: Spot | null) => void
}

const DRAG_THRESHOLD = 3
const DOUBLE_CLICK_ZOOM = 2

/** One sheet that people can drag, zoom, and point at. */
export function StagePane(props: StagePaneProps) {
  const { layout, zoom, height, background, tool, canComment, isAnimated, tags, picture, children, onLens } = props
  const { sheet, pane, center } = layout
  const classes = useStagePaneStyles()
  const start = useRef<{ pointerX: number; pointerY: number; x: number; y: number } | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const width = sheet.width * zoom.scale
  const sheetHeight = sheet.height * zoom.scale

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    // Popovers are inside the sheet for React, but not on the page.
    const isInside = event.target instanceof Node && event.currentTarget.contains(event.target)

    if (!tool && event.button === 0 && isInside) {
      start.current = { pointerX: event.clientX, pointerY: event.clientY, x: zoom.x, y: zoom.y }
      event.currentTarget.setPointerCapture(event.pointerId)
      setIsDragging(true)
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    if (!start.current) {
      return
    }

    const { pointerX, pointerY, x, y } = start.current
    const movedX = event.clientX - pointerX
    const movedY = event.clientY - pointerY

    if (Math.abs(movedX) + Math.abs(movedY) > DRAG_THRESHOLD) {
      zoom.panTo(x + movedX, y + movedY)
    }
  }

  function handlePointerUp() {
    start.current = null
    setIsDragging(false)
  }

  return (
    <div
      role="presentation"
      className={mergeClasses(classes.pane, !tool && classes.draggable, isDragging && classes.dragging)}
      style={{ width: pane.width, height }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={() => (zoom.isFit ? zoom.zoomBy(DOUBLE_CLICK_ZOOM) : zoom.reset())}
    >
      <div
        data-custom="picture"
        className={mergeClasses(
          classes.sheet,
          isAnimated && !isDragging && classes.animated,
          tool === "magnifier" && classes.magnified,
          tool === "comment" && canComment && classes.commentable
        )}
        style={{
          left: center.x - width / 2 + zoom.x,
          top: center.y - sheetHeight / 2 + zoom.y,
          width,
          height: sheetHeight,
          background
        }}
        onPointerMove={(event) => tool === "magnifier" && onLens(findSpot(event))}
        onPointerLeave={() => onLens(null)}
      >
        <div className={classes.paper}>{picture}</div>
        {children}
      </div>
      <div className={classes.tags}>{tags}</div>
    </div>
  )
}

function findSpot({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>): Spot {
  const { left, top, width, height } = currentTarget.getBoundingClientRect()

  return { x: (clientX - left) / width, y: (clientY - top) / height }
}
