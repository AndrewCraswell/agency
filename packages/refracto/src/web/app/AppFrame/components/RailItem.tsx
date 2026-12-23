import { Caption1, mergeClasses, NavItem } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import type { MouseEvent, ReactElement } from "react"
import { useNavigationRailStyles } from "./NavigationRail.styles.ts"

export interface RailItemProps {
  to: "/accessibility" | "/library" | "/runs" | "/settings" | "/team"
  /** The page that is open. */
  page: string
  icon: ReactElement
  children: string
}

export function RailItem({ to, page, icon, children }: RailItemProps) {
  const classes = useNavigationRailStyles()
  const navigate = useNavigate()
  const isOpen = page === to

  function handleClick(event: MouseEvent) {
    // Leave Ctrl+click and the like to the browser, so people can open pages in new tabs.
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault()
      void navigate({ to })
    }
  }

  return (
    <NavItem
      value={to}
      href={to}
      icon={icon}
      className={mergeClasses(classes.item, isOpen && classes.openItem)}
      onClick={handleClick}
    >
      <Caption1 className={mergeClasses(classes.label, isOpen && classes.openLabel)}>{children}</Caption1>
    </NavItem>
  )
}
