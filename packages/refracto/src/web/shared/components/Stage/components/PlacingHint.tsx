import { Body1, Button } from "@fluentui/react-components"
import { usePlacingHintStyles } from "./PlacingHint.styles.ts"

export interface PlacingHintProps {
  onDone: () => void
}

/** Takes the place of the decisions while someone chooses what to comment on. */
export function PlacingHint({ onDone }: PlacingHintProps) {
  const classes = usePlacingHintStyles()

  return (
    <span className={classes.root}>
      <Body1>Click a part, or drag over an area</Body1>
      <Button onClick={onDone}>Done</Button>
    </span>
  )
}
