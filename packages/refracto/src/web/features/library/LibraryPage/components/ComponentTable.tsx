import type { ComponentSummary } from "../../../../../review/model.ts"
import { DataTable } from "../../../../shared/components/DataTable/DataTable.tsx"
import { componentColumns } from "./componentColumns.tsx"

export interface ComponentTableProps {
  components: readonly ComponentSummary[]
  sort: { column: string; descending: boolean }
  onSort: (column: string, descending: boolean) => void
  hidesHeader?: boolean
}

export function ComponentTable({ components, sort, onSort, hidesHeader = false }: ComponentTableProps) {
  return (
    <DataTable
      sort={{ sortColumn: sort.column, sortDirection: sort.descending ? "descending" : "ascending" }}
      onSort={onSort}
      hidesHeader={hidesHeader}
      label="Components"
      rows={components}
      columns={componentColumns}
      getId={({ id }) => id}
    />
  )
}
