import { Button, Link, mergeClasses, Subtitle2 } from "@fluentui/react-components"
import { QuestionCircle20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import { NotificationsButton } from "../../../features/notifications/NotificationsButton/NotificationsButton.tsx"
import { GlobalSearch } from "../../../features/search/GlobalSearch.tsx"
import { Hint } from "../../../shared/components/Hint/Hint.tsx"
import { Logo } from "../../../shared/components/Logo/Logo.tsx"
import { usePageLink } from "../../../shared/hooks/usePageLink.ts"
import { AccountMenu } from "./AccountMenu.tsx"
import { useTopBarStyles } from "./TopBar.styles.ts"

export interface TopBarProps {
  onShowShortcuts: () => void
}

export function TopBar({ onShowShortcuts }: TopBarProps) {
  const classes = useTopBarStyles()
  const homeLink = usePageLink({ to: "/runs" })
  const [isSearching, setIsSearching] = useState(false)

  return (
    <header data-part="top-bar" className={mergeClasses(classes.bar, isSearching && classes.searching)}>
      <Link
        {...homeLink}
        appearance="subtle"
        aria-label="Refracto"
        className={mergeClasses(classes.home, isSearching && classes.aside)}
      >
        <Logo />
        <Subtitle2 className={classes.name}>Refracto</Subtitle2>
      </Link>
      <GlobalSearch isOpen={isSearching} onOpenChange={setIsSearching} />
      <div className={mergeClasses(classes.end, isSearching && classes.aside)}>
        <NotificationsButton />
        <Hint label="Keyboard shortcuts">
          <Button appearance="transparent" icon={<QuestionCircle20Regular />} onClick={onShowShortcuts} />
        </Hint>
        <AccountMenu onShowShortcuts={onShowShortcuts} />
      </div>
    </header>
  )
}
