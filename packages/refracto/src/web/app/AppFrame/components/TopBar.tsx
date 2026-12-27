import { Button, Link, mergeClasses, Subtitle2 } from "@fluentui/react-components"
import { QuestionCircle20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { GlobalSearch } from "../../../features/search/GlobalSearch.tsx"
import { Hint } from "../../../shared/components/Hint/Hint.tsx"
import { Logo } from "../../../shared/components/Logo/Logo.tsx"
import { projectAddress } from "../../../shared/projectAddress.ts"
import { AccountMenu } from "./AccountMenu.tsx"
import { useTopBarStyles } from "./TopBar.styles.ts"

export interface TopBarProps {
  onShowShortcuts: () => void
}

export function TopBar({ onShowShortcuts }: TopBarProps) {
  const classes = useTopBarStyles()
  const navigate = useNavigate()
  const [isSearching, setIsSearching] = useState(false)

  return (
    <header data-part="top-bar" className={mergeClasses(classes.bar, isSearching && classes.searching)}>
      <Link
        appearance="subtle"
        href={`${projectAddress}/runs`}
        aria-label="Refracto"
        className={mergeClasses(classes.home, isSearching && classes.aside)}
        onClick={(event) => {
          event.preventDefault()
          void navigate({ to: "/runs" })
        }}
      >
        <Logo />
        <Subtitle2 className={classes.name}>Refracto</Subtitle2>
      </Link>
      <GlobalSearch isOpen={isSearching} onOpenChange={setIsSearching} />
      <div className={mergeClasses(classes.end, isSearching && classes.aside)}>
        <Hint label="Keyboard shortcuts">
          <Button appearance="transparent" icon={<QuestionCircle20Regular />} onClick={onShowShortcuts} />
        </Hint>
        <AccountMenu onShowShortcuts={onShowShortcuts} />
      </div>
    </header>
  )
}
