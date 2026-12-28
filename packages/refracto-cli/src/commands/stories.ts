/** The stories that a command is about. */
export const STORIES = {
  type: "positional",
  required: false,
  valueHint: "stories...",
  description: "Story IDs, such as button--primary, or button--primary/dark for one mode"
} as const
