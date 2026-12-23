export const PHONE_QUERY = "(max-width: 640px)"

/** The app's one phone layout: places along the bottom, and everything else in one column. */
export const PHONE = `@media ${PHONE_QUERY}` as const

/** Here there is no room for a panel beside the page, so it covers the page. */
export const COVERING_QUERY = "(max-width: 760px)"

export const COVERING = `@media ${COVERING_QUERY}` as const

/** Up to this width, the tools of a picture need more than one row. */
export const TIGHT_WIDTH = 520

/** The same for styles, wherever the picture's column is a container. */
export const TIGHT = `@container (max-width: ${TIGHT_WIDTH}px)` as const
