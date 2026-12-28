import type { ProjectSummary } from "../../../../review/model.ts"
import { CardGrid } from "../../../shared/components/CardGrid/CardGrid.tsx"
import { ProjectCard } from "../../../shared/components/ProjectCard/ProjectCard.tsx"

export interface ProjectGridProps {
  projects: readonly ProjectSummary[]
  /** The color of their team. */
  tint?: string
  mostColumns: number
}

export const CARD_WIDTH = 256

export function ProjectGrid({ projects, tint, mostColumns }: ProjectGridProps) {
  return (
    <CardGrid minWidth={CARD_WIDTH} mostColumns={mostColumns}>
      {projects.map((project) => (
        <ProjectCard key={project.id} project={project} tint={tint} />
      ))}
    </CardGrid>
  )
}
