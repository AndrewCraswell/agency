import { Button } from "@fluentui/react-components"
import { ArrowLeft20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useBackButtonStyles } from "./BackButton.styles.ts"

export interface BackButtonProps {
  to: "/accessibility" | "/library" | "/runs"
  children: string
}

/** The way out of a run or a component. It says the same thing in the same corner every time. */
export function BackButton({ to, children }: BackButtonProps) {
  const classes = useBackButtonStyles()
  const navigate = useNavigate()

  return (
    <Button
      appearance="subtle"
      icon={<ArrowLeft20Regular />}
      aria-label={children}
      className={classes.button}
      onClick={() => navigate({ to })}
    >
      <span className={classes.label}>{children}</span>
    </Button>
  )
}
