import { Text } from "@fluentui/react-components"
import { useCodeLineStyles } from "./CodeLine.styles.ts"

export interface CodeLineProps {
  code: string
}

/** A short piece of code, such as a selector. */
export function CodeLine({ code }: CodeLineProps) {
  const classes = useCodeLineStyles()

  return (
    <Text as="span" font="monospace" size={200} className={classes.root}>
      {code}
    </Text>
  )
}
