import { Body1, Body1Strong } from "@fluentui/react-components"
import { CoverLink } from "../../../../shared/components/CoverLink/CoverLink.tsx"
import type { DataTableColumn } from "../../../../shared/components/DataTable/DataTable.tsx"
import { OwnerLabel } from "../../../../shared/components/OwnerLabel/OwnerLabel.tsx"
import { PictureName } from "../../../../shared/components/PictureName/PictureName.tsx"
import type { ComponentProblems } from "../../describeIssues.ts"

export const issueColumns: readonly DataTableColumn<ComponentProblems>[] = [
  {
    id: "name",
    label: "Component",
    flex: "0 0 260px",
    compare: (a, b) => a.component.name.localeCompare(b.component.name),
    render: ({ component, issues }) => (
      <CoverLink
        address={{
          to: "/library/$componentId",
          params: { componentId: component.id },
          search: { tab: "accessibility" }
        }}
      >
        <PictureName name={component.name} kind={component.kind} picture={issues[0]?.picture ?? component.picture} />
      </CoverLink>
    )
  },
  {
    id: "fix",
    label: "What to fix",
    flex: "1 1 300px",
    isExtra: true,
    render: ({ titles }) => (
      <Body1 block wrap={false} truncate>
        {titles.join(", ")}
      </Body1>
    )
  },
  {
    id: "issues",
    label: "Issues",
    flex: "0 0 100px",
    compare: (a, b) => a.issues.length - b.issues.length,
    render: ({ issues }) => <Body1Strong>{issues.length}</Body1Strong>
  },
  {
    id: "owner",
    label: "Owner",
    flex: "0 0 190px",
    isExtra: true,
    compare: (a, b) => (a.component.owner?.name ?? "").localeCompare(b.component.owner?.name ?? ""),
    render: ({ component }) => <OwnerLabel owner={component.owner} />
  }
]
