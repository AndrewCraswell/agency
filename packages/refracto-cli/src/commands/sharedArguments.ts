import { browserModeKey } from "@better-apps/refracto/contracts/browserModes"
import { captureKey } from "@better-apps/refracto/contracts/captureMode"

export const EXAMPLE_CAPTURE = captureKey("button--primary", browserModeKey("dark", "chrome"))

/** The stories that a command is about. */
export const STORIES = {
  type: "positional",
  required: false,
  valueHint: "stories...",
  description: `Story IDs, such as button--primary, or ${EXAMPLE_CAPTURE} for one mode`
} as const

/** What stands for a run in the dashboard. */
export const RUN_NAME = "The number of a pull request, a branch, a commit, or the address or ID of a run"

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

/** The organization follows from one of its projects. */
export const ORGANIZATION_OF = {
  type: "string",
  valueHint: "project",
  description: "The name or ID of a project in the organization, if it isn't the one of this folder"
} as const

/** What someone can do in an organization, from the most to the least. */
export const ROLES = ["admin", "reviewer", "viewer"] as const

export type Role = (typeof ROLES)[number]

/** What people can do who join an organization by themselves. */
export const NEW_PEOPLE_ROLES = ["reviewer", "viewer"] as const

/** Who can open the projects that only a deleted team had. */
export const OPENS_TO = ["admins", "everyone"] as const

export type OpensTo = (typeof OPENS_TO)[number]

/** Who can open a project. */
export const PROJECT_AUDIENCES = ["everyone", "teams"] as const

/** How many runs Refracto looks back at to call a story flaky. */
export const RECENT_RUNS = 50

/** For something that nobody can undo. */
export const YES = { type: "boolean", description: "Do it without asking. Needed when nobody can answer" } as const

export const CAPTURE_ON = {
  type: "string",
  valueHint: "place",
  description: "Use refracto (default), github or the HTTPS address of your capture service"
} as const
