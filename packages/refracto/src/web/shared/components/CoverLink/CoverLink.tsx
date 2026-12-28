import { Link } from "@fluentui/react-components"
import type { MouseEventHandler, ReactNode } from "react"
import { usePageLink, type PageAddress } from "../../hooks/usePageLink.ts"
import { useCoverLinkStyles } from "./CoverLink.styles.ts"

export interface CoverLinkProps {
  address: PageAddress
  /** Its page is open beside it. */
  isCurrent?: boolean
  /** Can prevent that a plain click opens the page. */
  onClick?: MouseEventHandler<HTMLAnchorElement>
  children: ReactNode
}

/**
 * The name of a row or a card that leads to its page. The link covers the closest part around it that has a position, so
 * a click anywhere there works. Another link in it needs a position and a `zIndex` of its own.
 */
export function CoverLink({ address, isCurrent = false, onClick, children }: CoverLinkProps) {
  const classes = useCoverLinkStyles()

  return (
    <Link {...usePageLink(address, onClick)} aria-current={isCurrent ? "page" : undefined} className={classes.link}>
      {children}
    </Link>
  )
}
