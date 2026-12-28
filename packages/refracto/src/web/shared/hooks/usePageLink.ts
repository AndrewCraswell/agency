import { useLinkProps, type LinkProps } from "@tanstack/react-router"
import type { MouseEventHandler } from "react"

/** A page of the app, as in `navigate`. */
export type PageAddress = Pick<LinkProps, "params" | "search" | "to">

/** The props that make an `a` a link to a page. */
export type PageLink = ReturnType<typeof usePageLink>

/**
 * What an `a` needs to lead to a page of the app. The browser knows it as a link, so people can open it in a new tab,
 * copy its address, and find it with a screen reader. Only a plain click stays in the app, and `onClick` can prevent it.
 */
export function usePageLink(address: PageAddress, onClick?: MouseEventHandler<HTMLAnchorElement>) {
  // Without `exact`, a link back to the runs would say in a run that it is the current page.
  const { href = "", ...props } = useLinkProps({ ...address, onClick, activeOptions: { exact: true } })

  return { ...props, href }
}
