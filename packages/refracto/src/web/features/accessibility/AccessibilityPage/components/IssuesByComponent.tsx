import { Switch } from "@fluentui/react-components"
import { useState } from "react"
import type { SortChoice } from "../../../../../review/componentPages.ts"
import type { ListPart } from "../../../../../review/model.ts"
import { useGetIssueComponentsQuery } from "../../../../shared/api/reviewApi.ts"
import { DataTable } from "../../../../shared/components/DataTable/DataTable.tsx"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { Section } from "../../../../shared/components/Section/Section.tsx"
import { WindowedPages, PagePlaceholder } from "../../../../shared/components/WindowedPages.tsx"
import { issueColumns } from "./issueColumns.tsx"

export function IssuesByComponent() {
  const [mine, setMine] = useState(false)
  const [sort, setSort] = useState({ column: "issues", descending: true })
  const request = { ...sort, mine, from: 0, count: 32 }
  const { currentData, error, isFetching, refetch } = useGetIssueComponentsQuery(request)

  return (
    <Section
      title="By component"
      action={
        <Switch label="Only mine" labelPosition="before" checked={mine} onChange={(_, data) => setMine(data.checked)} />
      }
    >
      {error && <LoadError subject="These issues" error={error} isRetrying={isFetching} onRetry={refetch} />}
      {!error && !currentData && <PagePlaceholder height={300} />}
      {currentData?.total === 0 && <Placeholder isSmall title="None of your components have issues" />}
      {currentData && currentData.total > 0 && (
        <WindowedPages
          key={JSON.stringify(request)}
          count={currentData.total}
          pageSize={request.count}
          estimate={(n) => n * 68}
          render={(from, _, height) => (
            <IssuePart
              request={{ ...request, from }}
              height={height}
              onSort={(column, descending) => setSort({ column, descending })}
            />
          )}
        />
      )}
    </Section>
  )
}

function IssuePart({
  request,
  height,
  onSort
}: {
  request: SortChoice & ListPart & { mine: boolean }
  height: number
  onSort: (column: string, descending: boolean) => void
}) {
  const { currentData, error, isFetching, refetch } = useGetIssueComponentsQuery(request)

  if (error) {
    return <LoadError subject="These issues" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!currentData) {
    return <PagePlaceholder height={height} />
  }

  return (
    <DataTable
      label="Components with issues"
      rows={currentData.items}
      columns={issueColumns}
      getId={({ component }) => component.id}
      sort={{ sortColumn: request.column, sortDirection: request.descending ? "descending" : "ascending" }}
      hidesHeader={request.from > 0}
      onSort={onSort}
    />
  )
}
