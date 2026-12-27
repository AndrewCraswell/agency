import {
  BranchRequest20Regular,
  createFluentIcon,
  Cube20Regular,
  Grid20Regular,
  Image20Regular,
  PeopleTeam20Regular
} from "@fluentui/react-icons"
import type { ReactNode } from "react"
import type { SearchKind } from "../../../review/model.ts"

/** Fluent has icons for branches and pull requests, but none for a commit. */
export const Commit20Regular = createFluentIcon("Commit20Regular", "20", [
  "M10 6a4 4 0 0 1 3.97 3.5h3.53a.5.5 0 0 1 0 1h-3.53a4 4 0 0 1-7.94 0H2.5a.5.5 0 0 1 0-1h3.53A4 4 0 0 1 10 6Zm0 1a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"
])

/** What people read about each kind, such as "No teams yet". */
export const KIND_LOOKS = {
  projects: { label: "Projects", icon: <Grid20Regular /> },
  teams: { label: "Teams", icon: <PeopleTeam20Regular /> },
  pullRequests: { label: "Pull requests", icon: <BranchRequest20Regular /> },
  commits: { label: "Commits", icon: <Commit20Regular /> },
  components: { label: "Components", icon: <Cube20Regular /> },
  stories: { label: "Stories", icon: <Image20Regular /> }
} as const satisfies Record<SearchKind, { label: string; icon: ReactNode }>
