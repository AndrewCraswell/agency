import { useLinkProps, type LinkProps } from "@tanstack/react-router"

/** A page of the app, as in `navigate`. */
export type PageAddress = Pick<LinkProps, "params" | "search" | "to">

/**
 * What an `a` needs to lead to a page of the app. The browser knows it as a link, so people can open it in a new tab,
 * copy its address, and find it with a screen reader. Only a plain click stays in the app.
 */
export const usePageLink = (address: PageAddress) => useLinkProps(address)
