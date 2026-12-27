export const NARROW_QUERY = "(max-width: 1000px)"

/** Here the picture lies below the words, because there is no room beside them. */
export const NARROW = `@media ${NARROW_QUERY}` as const
