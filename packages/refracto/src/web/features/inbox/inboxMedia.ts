export const NARROW_QUERY = "(max-width: 1155px)"

/** Below this, a message goes below its picture instead of beside it. */
export const SMALL = "@media (max-width: 900px)"

/** Below this, there is room for the list or for a message, but not for both. */
export const NARROW = `@media ${NARROW_QUERY}` as const
