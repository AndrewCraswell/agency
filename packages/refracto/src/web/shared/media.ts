export const PHONE_QUERY = "(max-width: 640px)"

/** The app's one phone layout: places along the bottom, and everything else in one column. */
export const PHONE = `@media ${PHONE_QUERY}` as const
