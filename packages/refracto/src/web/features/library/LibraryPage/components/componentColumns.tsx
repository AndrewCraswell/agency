import type { ComponentSummary } from "../../../../../review/model.ts"
import { Age } from "../../../../shared/components/Age/Age.tsx"
import { CoverLink } from "../../../../shared/components/CoverLink/CoverLink.tsx"
import type { DataTableColumn } from "../../../../shared/components/DataTable/DataTable.tsx"
import { OwnerLabel } from "../../../../shared/components/OwnerLabel/OwnerLabel.tsx"
import { PictureName } from "../../../../shared/components/PictureName/PictureName.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { ComponentHealth } from "./ComponentHealth.tsx"

export const componentColumns: readonly DataTableColumn<ComponentSummary>[] = [
  {
    id: "name",
    label: "Component",
    flex: "1 1 280px",
    compare: (a, b) => a.name.localeCompare(b.name),
    render: (component) => (
      <CoverLink address={{ to: "/library/$componentId", params: { componentId: component.id } }}>
        <PictureName {...component} />
      </CoverLink>
    )
  },
  {
    id: "kind",
    label: "Kind",
    flex: "0 0 140px",
    isExtra: true,
    compare: (a, b) => a.kind.localeCompare(b.kind),
    render: ({ kind }) => kind
  },
  {
    id: "stories",
    label: "Stories",
    flex: "0 0 100px",
    isExtra: true,
    compare: (a, b) => a.storyCount - b.storyCount,
    render: ({ storyCount }) => storyCount
  },
  {
    id: "health",
    label: "Health",
    flex: "0 0 110px",
    compare: (a, b) => a.issueCount - b.issueCount,
    render: (component) => <ComponentHealth component={component} showsPassed />
  },
  {
    id: "owner",
    label: "Owner",
    flex: "0 0 190px",
    isExtra: true,
    compare: (a, b) => (a.owner?.name ?? "").localeCompare(b.owner?.name ?? ""),
    render: ({ owner }) => <OwnerLabel owner={owner} />
  },
  {
    id: "changed",
    label: "Last change",
    flex: "0 0 120px",
    isExtra: true,
    compare: (a, b) => (b.changedAt ?? "").localeCompare(a.changedAt ?? ""),
    render: ({ changedAt }) => (changedAt ? <Age time={changedAt} /> : <Quiet>Never</Quiet>)
  }
]
