import { Link } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { usePageLink, type PageAddress } from "../../hooks/usePageLink.ts"
import { useCoverLinkStyles } from "./CoverLink.styles.ts"

export interface CoverLinkProps {
  address: PageAddress
  children: ReactNode
}

/**
 * The name of a row that leads to its page. The link covers the closest part around it that has a position, so a click
 * anywhere there works. Another link in it needs a position and a `zIndex` of its own.
 */
export function CoverLink({ address, children }: CoverLinkProps) {
  const classes = useCoverLinkStyles()

  return (
    <Link {...usePageLink(address)} className={classes.link}>
      {children}
    </Link>
  )
}
