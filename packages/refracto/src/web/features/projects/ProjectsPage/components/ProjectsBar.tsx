import { mergeClasses, Tab, TabList } from "@fluentui/react-components"
import type { ReactNode } from "react"
import { ProjectSearch, type ProjectSearchProps } from "../../components/ProjectSearch.tsx"
import type { TeamScope } from "../useTeamScope.ts"
import { useProjectsBarStyles } from "./ProjectsBar.styles.ts"

export interface ProjectsBarProps extends ProjectSearchProps {
  /** Null when there are no teams to choose from. */
  scope: TeamScope | null
  onScopeChange: (scope: TeamScope) => void
  /** Goes beside the search. */
  action: ReactNode
}

export function ProjectsBar({ scope, onScopeChange, action, ...search }: ProjectsBarProps) {
  const classes = useProjectsBarStyles()

  return (
    <div className={classes.bar}>
      {scope && (
        <TabList
          selectedValue={scope}
          className={classes.tabs}
          onTabSelect={(_, { value }) => onScopeChange(value === "all" ? "all" : "mine")}
        >
          <Tab value="mine">Your teams</Tab>
          <Tab value="all">All teams</Tab>
        </TabList>
      )}
      <div className={mergeClasses(classes.tools, !scope && classes.toolsFirst)}>
        <ProjectSearch {...search} />
        {action}
      </div>
    </div>
  )
}
