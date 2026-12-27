import { Button, SearchBox } from "@fluentui/react-components"
import { Search48Regular } from "@fluentui/react-icons"
import { parseAsString, useQueryState } from "nuqs"
import type { ReactNode } from "react"
import type { CompanyProjects } from "../../../../../review/model.ts"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { findProjects } from "../ProjectsPage.utils.ts"
import { ProjectCards } from "./ProjectCards.tsx"
import { useProjectListStyles } from "./ProjectList.styles.ts"

export interface ProjectListProps {
  companies: readonly CompanyProjects[]
  /** Goes beside the search. */
  action: ReactNode
}

/** The search lives in the address, so that people can share what they see. */
export function ProjectList({ companies, action }: ProjectListProps) {
  const classes = useProjectListStyles()
  const [filter, setFilter] = useQueryState("filter", parseAsString.withDefault(""))
  const shown = findProjects(companies, filter)

  return (
    <>
      <div className={classes.bar}>
        <SearchBox
          placeholder="Find a project"
          aria-label="Find a project"
          value={filter}
          className={classes.search}
          onChange={(_, { value }) => setFilter(value || null)}
        />
        {action}
      </div>
      {shown.length === 0 && (
        <Placeholder
          icon={<Search48Regular />}
          title={`No project called “${filter.trim()}”`}
          actions={<Button onClick={() => setFilter(null)}>Clear search</Button>}
        >
          Search looks at names, repositories, and folders.
        </Placeholder>
      )}
      {shown.map(({ id, name, projects }) => (
        <ProjectCards key={id} title={companies.length > 1 ? name : null} projects={projects} />
      ))}
    </>
  )
}
