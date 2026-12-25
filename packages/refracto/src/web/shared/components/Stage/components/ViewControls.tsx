import { Caption1, Card, Slider } from "@fluentui/react-components"
import type { StageMode } from "../Stage.types.ts"
import { useViewControlsStyles } from "./ViewControls.styles.ts"

export interface ViewControlsProps {
  mode: StageMode
  labels: readonly [before: string, after: string]
  mix: number
  sensitivity: number
  onMix: (mix: number) => void
  onSensitivity: (sensitivity: number) => void
}

/** The one control that some ways to compare need. */
export function ViewControls({ mode, labels, mix, sensitivity, onMix, onSensitivity }: ViewControlsProps) {
  const classes = useViewControlsStyles()
  const [before, after] = labels

  switch (mode) {
    case "overlay":
      return (
        <Card size="small" className={classes.panel}>
          <Caption1>{before}</Caption1>
          <Slider
            size="small"
            aria-label="Fade from before to after"
            value={mix}
            className={classes.slider}
            onChange={(_, { value }) => onMix(value)}
          />
          <Caption1>{after}</Caption1>
        </Card>
      )
    case "difference":
      return (
        <Card size="small" className={classes.panel}>
          <Caption1>Sensitivity</Caption1>
          <Slider
            size="small"
            aria-label="Sensitivity"
            value={sensitivity}
            className={classes.slider}
            onChange={(_, { value }) => onSensitivity(value)}
          />
        </Card>
      )
    case "one":
    case "side":
    case "slider":
      return null
  }
}
