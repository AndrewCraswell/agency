import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useLostTouchStyles } from "./LostTouch.styles.ts"

export interface LostTouchProps {
  isOffline: boolean
  /** Until there is a run, none can go on. */
  hasStarted: boolean
  onRetry: () => void
}

/** Says that the page is old, while it still shows what it knew. */
export function LostTouch({ isOffline, hasStarted, onRetry }: LostTouchProps) {
  const classes = useLostTouchStyles()

  return (
    <div className={classes.root}>
      <InlineMessage intent="warning" action={{ label: "Try again", onClick: onRetry }}>
        {isOffline ? "You’re offline." : "Refracto isn’t answering."}
        {hasStarted && " The run goes on."}
      </InlineMessage>
    </div>
  )
}
