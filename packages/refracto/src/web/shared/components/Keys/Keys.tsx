import { Caption1 } from "@fluentui/react-components"
import { Fragment } from "react"
import { useKeysStyles } from "./Keys.styles.ts"

export interface KeysProps {
  /** One key, or several to press together. */
  keys: readonly string[]
}

/** Keys as they are on a keyboard, such as Ctrl + K. */
export function Keys({ keys }: KeysProps) {
  const classes = useKeysStyles()

  return (
    <span className={classes.keys}>
      {keys.map((key, index) => (
        <Fragment key={key}>
          {index > 0 && <Caption1>+</Caption1>}
          <kbd className={classes.key}>{key}</kbd>
        </Fragment>
      ))}
    </span>
  )
}
