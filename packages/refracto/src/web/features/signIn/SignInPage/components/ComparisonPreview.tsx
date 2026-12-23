import { Caption1Strong, Card, FluentProvider, webLightTheme } from "@fluentui/react-components"
import { useComparisonPreviewStyles } from "./ComparisonPreview.styles.ts"
import { SamplePage } from "./SamplePage.tsx"

/** The lens over the sample page, in pixels. */
const LENS = { left: 590, top: 588, radius: 176, zoom: 1.45 }

/** What Refracto does, in one picture: a page as it was, and through the lens as it is now. */
export function ComparisonPreview() {
  const classes = useComparisonPreviewStyles()
  const { left, top, radius, zoom } = LENS

  return (
    <FluentProvider theme={webLightTheme} aria-hidden className={classes.frame}>
      <SamplePage />
      <div
        className={classes.lens}
        style={{ left: left - radius, top: top - radius, width: radius * 2, height: radius * 2 }}
      >
        <div
          className={classes.zoomed}
          style={{ transform: `translate(${radius - left * zoom}px, ${radius - top * zoom}px) scale(${zoom})` }}
        >
          <SamplePage isChanged />
        </div>
      </div>
      <Card size="small" className={classes.caption} style={{ left: left - radius - 60, top: top + radius - 36 }}>
        <Caption1Strong>5 buttons changed</Caption1Strong>
      </Card>
    </FluentProvider>
  )
}
