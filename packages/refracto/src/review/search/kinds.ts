import type { SearchKind } from "../model.ts"

/** Every kind, in the order that people see them. */
export const SEARCH_KINDS = [
  "projects",
  "teams",
  "pullRequests",
  "commits",
  "components",
  "stories"
] as const satisfies readonly SearchKind[]
