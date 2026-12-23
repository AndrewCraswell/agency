import { Button, Caption1, Card, mergeClasses, Slider } from "@fluentui/react-components"
import { Pause20Regular, Play20Regular } from "@fluentui/react-icons"
import { Hint } from "../../Hint/Hint.tsx"
import type { StageMode } from "../Stage.types.ts"
import type { useBlink } from "../useBlink.ts"
import { PictureTag } from "./PictureTag.tsx"
import { useViewControlsStyles } from "./ViewControls.styles.ts"

export interface ViewControlsProps {
  mode: StageMode
  labels: readonly [before: string, after: string]
  mix: number
  sensitivity: number
  blink: ReturnType<typeof useBlink>
  onMix: (mix: number) => void
  onSensitivity: (sensitivity: number) => void
}

/** The one control that some ways to compare need. */
export function ViewControls({ mode, labels, mix, sensitivity, blink, onMix, onSensitivity }: ViewControlsProps) {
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
    case "blink":
      return (
        <Card size="small" className={mergeClasses(classes.panel, classes.blink)}>
          <PictureTag isActive={blink.showsBefore}>{before}</PictureTag>
          <PictureTag isActive={!blink.showsBefore}>{after}</PictureTag>
          <Hint label={blink.isPlaying ? "Pause" : "Play"}>
            <Button
              size="small"
              appearance="subtle"
              icon={blink.isPlaying ? <Pause20Regular /> : <Play20Regular />}
              onClick={blink.togglePlaying}
            />
          </Hint>
        </Card>
      )
    default:
      return null
  }
}
