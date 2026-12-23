import { Button } from "@fluentui/react-components"
import { ArrowLeft20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useBackButtonStyles } from "./BackButton.styles.ts"

export interface BackButtonProps {
  to: "/accessibility" | "/inbox" | "/library" | "/runs"
  /** Goes back to what the page showed, such as its filter. */
  keepsSearch?: boolean
  children: string
}

/** The way out of a run or a component. It says the same thing in the same corner every time. */
export function BackButton({ to, keepsSearch = false, children }: BackButtonProps) {
  const classes = useBackButtonStyles()
  const navigate = useNavigate()

  return (
    <Button
      appearance="subtle"
      icon={<ArrowLeft20Regular />}
      aria-label={children}
      className={classes.button}
      onClick={() => navigate({ to, ...(keepsSearch && { search: true }) })}
    >
      <span className={classes.label}>{children}</span>
    </Button>
  )
}
