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
  const classes = useProjectBadgeStyles()
  const { label, color } = LOOKS[findNeed(project)]

  return (
    <Badge appearance="tint" size="large" color={color} className={classes.badge}>
      {label}
    </Badge>
  )
}
