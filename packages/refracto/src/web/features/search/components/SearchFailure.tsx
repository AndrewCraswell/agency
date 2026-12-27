import { Body1, Button } from "@fluentui/react-components"
import { PlugDisconnected20Regular } from "@fluentui/react-icons"
import { useSearchFailureStyles } from "./SearchFailure.styles.ts"

export interface SearchFailureProps {
  isRetrying: boolean
  onRetry: () => void
}

export function SearchFailure({ isRetrying, onRetry }: SearchFailureProps) {
  const classes = useSearchFailureStyles()

  return (
    <output className={classes.failure}>
      <PlugDisconnected20Regular className={classes.icon} />
      <Body1 className={classes.words}>The search didn’t load</Body1>
      <Button size="small" disabledFocusable={isRetrying} onClick={onRetry}>
        {isRetrying ? "Trying again" : "Try again"}
      </Button>
    </output>
  )
}
