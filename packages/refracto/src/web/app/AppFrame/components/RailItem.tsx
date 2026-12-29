import { Caption1, mergeClasses, NavItem } from "@fluentui/react-components"
import type { ReactElement } from "react"
import { usePageLink } from "../../../shared/hooks/usePageLink.ts"
import { useNavigationRailStyles } from "./NavigationRail.styles.ts"

export interface RailItemProps {
  to: "/accessibility" | "/library" | "/projects" | "/runs" | "/settings" | "/team"
  /** The page that is open. */
  page: string
  icon: ReactElement
  children: string
}

export function RailItem({ to, page, icon, children }: RailItemProps) {
  const classes = useNavigationRailStyles()
  const link = usePageLink({ to })
  const isOpen = page === to

  return (
    <NavItem as="a" {...link} value={to} icon={icon} className={mergeClasses(classes.item, isOpen && classes.openItem)}>
      <Caption1 className={mergeClasses(classes.label, isOpen && classes.openLabel)}>{children}</Caption1>
    </NavItem>
  )
}
