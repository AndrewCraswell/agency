import { useNavigate } from "@tanstack/react-router"
import type { ComponentSummary } from "../../../../../review/model.ts"
import { DataTable } from "../../../../shared/components/DataTable/DataTable.tsx"
import { componentColumns } from "./componentColumns.tsx"

export interface ComponentTableProps {
  components: readonly ComponentSummary[]
}

export function ComponentTable({ components }: ComponentTableProps) {
  const navigate = useNavigate()

  return (
    <DataTable
      label="Components"
      rows={components}
      columns={componentColumns}
      getId={({ id }) => id}
      onOpen={({ id }) => navigate({ to: "/library/$componentId", params: { componentId: id } })}
    />
  )
}
