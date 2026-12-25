import { Caption1Strong, Card, FluentProvider, mergeClasses, webLightTheme } from "@fluentui/react-components"
import { useState, type PointerEvent } from "react"
import { useSize } from "../../../../shared/hooks/useSize.ts"
import { useComparisonPreviewStyles } from "./ComparisonPreview.styles.ts"
import { FLIGHTS, SamplePage } from "./SamplePage.tsx"

const RADIUS = 176
const ZOOM = 1.45

/** Where the lens lies until someone moves it: over the buttons, which are at the right edge of the sample page. */
const REST = { right: 182, top: 588 }

/** Between these widths, the sample page has its own size. Beyond them, it grows or shrinks with the window. */
const NARROWEST = 772
const WIDEST = 1080

/** What Refracto does, in one picture: a page as it was, and through the lens as it is now. The lens follows the pointer. */
export function ComparisonPreview() {
  const classes = useComparisonPreviewStyles()
  const [ref, size] = useSize<HTMLDivElement>()
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)
  const width = Math.max(NARROWEST, Math.min(WIDEST, size.width))
  const scale = size.width / width
  const { x, y } = pointer ?? { x: width - REST.right, y: REST.top }

  function handlePointerMove({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>) {
    const { left, top } = currentTarget.getBoundingClientRect()
    setPointer({ x: (clientX - left) / scale, y: (clientY - top) / scale })
  }

  return (
    <div
      ref={ref}
      role="presentation"
      className={classes.frame}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setPointer(null)}
    >
      {scale > 0 && (
        <FluentProvider
          theme={webLightTheme}
          aria-hidden
          className={classes.canvas}
          style={{ width, height: size.height / scale, transform: `scale(${scale})` }}
        >
          <SamplePage />
          <div
            data-custom="magnifier"
            className={mergeClasses(classes.lens, !pointer && classes.resting)}
            style={{ transform: `translate(${x - RADIUS}px, ${y - RADIUS}px)`, width: RADIUS * 2, height: RADIUS * 2 }}
          >
            <div className={classes.glass}>
              <div
                className={mergeClasses(classes.zoomed, !pointer && classes.resting)}
                style={{
                  width,
                  height: size.height / scale,
                  transform: `translate(${RADIUS - x * ZOOM}px, ${RADIUS - y * ZOOM}px) scale(${ZOOM})`
                }}
              >
                <SamplePage isChanged />
              </div>
            </div>
            <Card size="small" className={classes.caption}>
              <Caption1Strong>{FLIGHTS.length} buttons changed</Caption1Strong>
            </Card>
          </div>
        </FluentProvider>
      )}
    </div>
  )
}
