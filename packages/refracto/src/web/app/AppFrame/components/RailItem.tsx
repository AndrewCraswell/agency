import { Caption1, CounterBadge, mergeClasses, NavItem } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import type { MouseEvent, ReactElement } from "react"
import { isPlainClick } from "../../../shared/isPlainClick.ts"
import { projectAddress } from "../../../shared/projectAddress.ts"
import { useNavigationRailStyles } from "./NavigationRail.styles.ts"

export interface RailItemProps {
  to: "/accessibility" | "/inbox" | "/library" | "/projects" | "/runs" | "/settings" | "/team"
  /** The page that is open. */
  page: string
  icon: ReactElement
  /** How many new things are there. */
  count?: number
  children: string
}

export function RailItem({ to, page, icon, count = 0, children }: RailItemProps) {
  const classes = useNavigationRailStyles()
  const navigate = useNavigate()
  const isOpen = page === to

  function handleClick(event: MouseEvent) {
    if (isPlainClick(event)) {
      event.preventDefault()
      void navigate({ to })
    }
  }

  return (
    <NavItem
      value={to}
      href={projectAddress + to}
      icon={icon}
      className={mergeClasses(classes.item, isOpen && classes.openItem)}
      onClick={handleClick}
    >
      <Caption1 className={mergeClasses(classes.label, isOpen && classes.openLabel)}>{children}</Caption1>
      {count > 0 && (
        <CounterBadge
          count={count}
          size="small"
          color="danger"
          aria-label={`${count} unread`}
          className={classes.count}
        />
      )}
    </NavItem>
  )
}
