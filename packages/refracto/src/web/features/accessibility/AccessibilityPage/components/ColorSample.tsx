import { Body1Strong, Caption1, Title2 } from "@fluentui/react-components"
import { useColorSampleStyles } from "./ColorSample.styles.ts"

export interface ColorSampleProps {
  color: string
  label: string
  caption: string
}

/** Two letters in a text color, with its contrast. */
export function ColorSample({ color, label, caption }: ColorSampleProps) {
  const classes = useColorSampleStyles()

  return (
    <span className={classes.root}>
      <Title2 as="span" style={{ color }}>
        Aa
      </Title2>
      <span className={classes.words}>
        <Body1Strong className={classes.label}>{label}</Body1Strong>
        <Caption1>{caption}</Caption1>
      </span>
    </span>
  )
}
