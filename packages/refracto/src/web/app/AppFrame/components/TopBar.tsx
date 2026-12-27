import { Button, Link, Subtitle2 } from "@fluentui/react-components"
import { QuestionCircle20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { Hint } from "../../../shared/components/Hint/Hint.tsx"
import { Logo } from "../../../shared/components/Logo/Logo.tsx"
import { projectAddress } from "../../../shared/projectAddress.ts"
import { AccountMenu } from "./AccountMenu.tsx"
import { GlobalSearch } from "./GlobalSearch.tsx"
import { useTopBarStyles } from "./TopBar.styles.ts"

export interface TopBarProps {
  onShowShortcuts: () => void
}

export function TopBar({ onShowShortcuts }: TopBarProps) {
  const classes = useTopBarStyles()
  const navigate = useNavigate()

  return (
    <header data-part="top-bar" className={classes.bar}>
      <Link
        appearance="subtle"
        href={`${projectAddress}/runs`}
        aria-label="Refracto"
        className={classes.home}
        onClick={(event) => {
          event.preventDefault()
          void navigate({ to: "/runs" })
        }}
      >
        <Logo />
        <Subtitle2 className={classes.name}>Refracto</Subtitle2>
      </Link>
      <GlobalSearch />
      <div className={classes.end}>
        <Hint label="Keyboard shortcuts">
          <Button appearance="transparent" icon={<QuestionCircle20Regular />} onClick={onShowShortcuts} />
        </Hint>
        <AccountMenu onShowShortcuts={onShowShortcuts} />
      </div>
    </header>
  )
}
