/** The stories that a command is about. */
export const STORIES = {
  type: "positional",
  required: false,
  valueHint: "stories...",
  description: "Story IDs, such as button--primary, or button--primary/dark for one mode"
} as const

/** A run that isn't on this computer. */
export const RUN = {
  type: "string",
  valueHint: "run",
  description: "Another run: the number of a pull request, a branch, a commit, or the address or ID of a run"
} as const

/** What someone can look for. */
export const FOUND_KINDS = ["pull-requests", "components", "stories", "commits", "projects", "teams"] as const

export type FoundKind = (typeof FOUND_KINDS)[number]

/** The project in the dashboard. */
export const PROJECT = {
  type: "string",
  valueHint: "project",
  description: "The name or ID of a project, if it isn't the one of this folder"
} as const
