import { Card } from "@fluentui/react-components"
import { Mail48Regular } from "@fluentui/react-icons"
import { useMailBadgeStyles } from "./MailBadge.styles.ts"

/** The picture for signing in with email. */
export function MailBadge() {
  const classes = useMailBadgeStyles()

  return (
    <Card className={classes.card}>
      <Mail48Regular />
    </Card>
  )
}
