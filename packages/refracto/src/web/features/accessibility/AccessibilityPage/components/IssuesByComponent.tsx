import { Switch } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { DataTable } from "../../../../shared/components/DataTable/DataTable.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { Section } from "../../../../shared/components/Section/Section.tsx"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import type { ComponentProblems } from "../../describeIssues.ts"
import { issueColumns } from "./issueColumns.tsx"

export interface IssuesByComponentProps {
  components: readonly ComponentProblems[]
}

export function IssuesByComponent({ components }: IssuesByComponentProps) {
  const navigate = useNavigate()
  const { isMe } = useMe()
  const [isOnlyMine, setIsOnlyMine] = useState(false)
  const shown = isOnlyMine ? components.filter(({ component }) => isMe(component.owner)) : components

  return (
    <Section
      title="By component"
      action={
        <Switch
          label="Only mine"
          labelPosition="before"
          checked={isOnlyMine}
          onChange={(_, { checked }) => setIsOnlyMine(checked)}
        />
      }
    >
      {shown.length > 0 ? (
        <DataTable
          label="Components with issues"
          rows={shown}
          columns={issueColumns}
          getId={({ component }) => component.id}
          sort={{ sortColumn: "issues", sortDirection: "descending" }}
          onOpen={({ component }) =>
            navigate({
              to: "/library/$componentId",
              params: { componentId: component.id },
              search: { tab: "accessibility" }
            })
          }
        />
      ) : (
        <Placeholder isSmall title="None of your components have issues" />
      )}
    </Section>
  )
}
