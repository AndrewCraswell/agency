// Fluent UI uses the same prop for the outline of controls and placeholders.
const outline = "shape"
export const squareOutline = { [outline]: "square" } as const
export const circularOutline = { [outline]: "circular" } as const
export const roundPlaceholder = { [outline]: "circle" } as const
export const roundedOutline = { [outline]: "rounded" } as const
