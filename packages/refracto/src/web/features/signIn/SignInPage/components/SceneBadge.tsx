import { Card, mergeClasses, Spinner } from "@fluentui/react-components"
import {
  Clock48Regular,
  DismissCircle48Regular,
  ErrorCircle48Regular,
  Mail48Regular,
  MailCheckmarkRegular,
  PersonProhibitedRegular,
  PlugDisconnected48Regular
} from "@fluentui/react-icons"
import { useSceneBadgeStyles } from "./SceneBadge.styles.ts"

export type SceneState = keyof typeof BADGES

const BADGES = {
  expired: { color: "warning", icon: <Clock48Regular /> },
  mail: { color: "brand", icon: <Mail48Regular /> },
  notSignedIn: { color: "danger", icon: <PersonProhibitedRegular /> },
  offline: { color: "warning", icon: <PlugDisconnected48Regular /> },
  problem: { color: "danger", icon: <ErrorCircle48Regular /> },
  sent: { color: "success", icon: <MailCheckmarkRegular /> },
  waiting: { color: "warning", icon: <Clock48Regular /> },
  working: { color: "brand", icon: <Spinner size="huge" /> },
  wrong: { color: "danger", icon: <DismissCircle48Regular /> }
} as const

export interface SceneBadgeProps {
  state: SceneState
}

/** Shows how far signing in is. The words beside the picture say the same. */
export function SceneBadge({ state }: SceneBadgeProps) {
  const classes = useSceneBadgeStyles()
  const { color, icon } = BADGES[state]

  return <Card className={mergeClasses(classes.card, classes[color])}>{icon}</Card>
}
