import { Badge, type BadgeProps } from "@fluentui/react-components"
import type { ProjectSummary } from "../../../../review/model.ts"
import { findNeed, type ProjectNeed } from "../../../../review/projects.ts"
import { useProjectBadgeStyles } from "./ProjectBadge.styles.ts"

export interface ProjectBadgeProps {
  project: Pick<ProjectSummary, "newestRun" | "waiting">
}

const LOOKS: Record<ProjectNeed, { label: string; color: BadgeProps["color"] }> = {
  review: { label: "Needs review", color: "brand" },
  fix: { label: "Needs a fix", color: "danger" },
  setup: { label: "Needs setup", color: "informative" },
  nothing: { label: "Up to date", color: "success" }
}

/** Says what a project needs, in one of four ways. Everyone who can open the project sees the same one. */
export function ProjectBadge({ project }: ProjectBadgeProps) {
  return <NeedBadge need={findNeed(project)} />
}

/** The same badge, for a page that knows more about a project than its last results. */
export function NeedBadge({ need }: { need: ProjectNeed }) {
  const classes = useProjectBadgeStyles()
  const { label, color } = LOOKS[need]

  return (
    <Badge appearance="tint" size="large" color={color} className={classes.badge}>
      {label}
    </Badge>
  )
}
