import { SearchBox } from "@fluentui/react-components"
import { useProjectSearchStyles } from "./ProjectSearch.styles.ts"
import type { ProjectFilter } from "./useProjectFilter.ts"

export type ProjectSearchProps = ProjectFilter

export function ProjectSearch({ filter, onFilterChange }: ProjectSearchProps) {
  const classes = useProjectSearchStyles()

  return (
    <SearchBox
      placeholder="Find a project"
      aria-label="Find a project"
      value={filter}
      className={classes.search}
      onChange={(_, { value }) => onFilterChange(value)}
    />
  )
}
