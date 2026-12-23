import { useUnreadDotStyles } from "./UnreadDot.styles.ts"

export function UnreadDot() {
  const classes = useUnreadDotStyles()

  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- There is no picture to load.
  return <span role="img" aria-label="Unread" className={classes.dot} />
}
