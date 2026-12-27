import type { ProjectSummary } from "../../../../../review/model.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { Section } from "../../../../shared/components/Section/Section.tsx"
import { ProjectCard } from "./ProjectCard.tsx"

export interface ProjectCardsProps {
  /** The company, for someone who is in several. */
  title: string | null
  projects: readonly ProjectSummary[]
}

export const CARD_WIDTH = 300
export const MOST_COLUMNS = 3

export function ProjectCards({ title, projects }: ProjectCardsProps) {
  const cards = (
    <CardGrid minWidth={CARD_WIDTH} mostColumns={MOST_COLUMNS}>
      {projects.map((project) => (
        <ProjectCard key={project.id} project={project} />
      ))}
    </CardGrid>
  )

  return title ? <Section title={title}>{cards}</Section> : cards
}
