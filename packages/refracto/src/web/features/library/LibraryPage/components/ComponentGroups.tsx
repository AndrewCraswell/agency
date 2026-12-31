import { groupBy } from "es-toolkit"
import type { ComponentSummary } from "../../../../../review/model.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { Section } from "../../../../shared/components/Section/Section.tsx"
import { ComponentCard } from "./ComponentCard.tsx"
import { useComponentGroupsStyles } from "./ComponentGroups.styles.ts"

export interface ComponentGroupsProps {
  components: readonly ComponentSummary[]
  page?: number
}

export function ComponentGroups({ components, page }: ComponentGroupsProps) {
  const classes = useComponentGroupsStyles()

  return Object.entries(groupBy(components, ({ kind }) => kind)).map(([kind, members]) => (
    <Section key={kind} title={kind} label={page ? `${kind}, page ${page}` : kind} className={classes.group}>
      <CardGrid minWidth={236}>
        {members.map((component) => (
          <ComponentCard key={component.id} component={component} />
        ))}
      </CardGrid>
    </Section>
  ))
}
