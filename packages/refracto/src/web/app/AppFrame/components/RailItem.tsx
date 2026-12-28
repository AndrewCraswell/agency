import { Caption1, CounterBadge, mergeClasses, NavItem } from "@fluentui/react-components"
import type { ReactElement } from "react"
import { usePageLink } from "../../../shared/hooks/usePageLink.ts"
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
  const link = usePageLink({ to })
  const isOpen = page === to

  return (
    <NavItem as="a" {...link} value={to} icon={icon} className={mergeClasses(classes.item, isOpen && classes.openItem)}>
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
