import type { ComponentSummary } from "../../../../../review/model.ts"
import { DataTable } from "../../../../shared/components/DataTable/DataTable.tsx"
import { componentColumns } from "./componentColumns.tsx"

export interface ComponentTableProps {
  components: readonly ComponentSummary[]
}

export function ComponentTable({ components }: ComponentTableProps) {
  return <DataTable label="Components" rows={components} columns={componentColumns} getId={({ id }) => id} />
}
