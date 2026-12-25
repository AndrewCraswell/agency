import {
  createTableColumn,
  DataGrid,
  DataGridBody,
  DataGridCell,
  DataGridHeader,
  DataGridHeaderCell,
  DataGridRow,
  mergeClasses,
  type TableColumnId
} from "@fluentui/react-components"
import type { ReactNode } from "react"
import { useDataTableStyles } from "./DataTable.styles.ts"

export interface DataTableColumn<Row> {
  id: string
  label: string
  /** How the column shares the width, as in CSS. */
  flex: string
  /** Leave the column out on phones. */
  isExtra?: boolean
  /** Leave the column out until there is a lot of room. */
  needsWideWindow?: boolean
  compare?: (a: Row, b: Row) => number
  render: (row: Row) => ReactNode
}

export interface DataTableProps<Row> {
  label: string
  rows: readonly Row[]
  columns: readonly DataTableColumn<Row>[]
  getId: (row: Row) => string
  onOpen?: (row: Row) => void
  sort?: { sortColumn: string; sortDirection: "ascending" | "descending" }
}

/** A list with columns that people can sort, and rows that open what they describe. */
export function DataTable<Row>({ label, rows, columns, getId, onOpen, sort }: DataTableProps<Row>) {
  const classes = useDataTableStyles()

  const tableColumns = columns.map(({ id, label: heading, compare, render }) =>
    createTableColumn<Row>({
      columnId: id,
      ...(compare && { compare }),
      renderHeaderCell: () => heading,
      renderCell: render
    })
  )

  const cellOf = (columnId: TableColumnId) => {
    const column = columns.find(({ id }) => id === columnId)

    return {
      className: mergeClasses(classes.cell, column?.isExtra && classes.extra, column?.needsWideWindow && classes.wide),
      style: { flex: column?.flex }
    }
  }

  return (
    <DataGrid
      items={[...rows]}
      columns={tableColumns}
      sortable
      defaultSortState={sort}
      getRowId={getId}
      focusMode={onOpen ? "row_unstable" : "composite"}
      aria-label={label}
      className={classes.table}
    >
      <DataGridHeader>
        <DataGridRow>
          {({ renderHeaderCell, columnId }) => (
            <DataGridHeaderCell {...cellOf(columnId)}>{renderHeaderCell()}</DataGridHeaderCell>
          )}
        </DataGridRow>
      </DataGridHeader>
      <DataGridBody<Row>>
        {({ item, rowId }) => (
          <DataGridRow<Row>
            key={rowId}
            className={mergeClasses(classes.row, onOpen && classes.link)}
            onClick={() => onOpen?.(item)}
            onKeyDown={(event: React.KeyboardEvent) => {
              if (event.key === "Enter" && event.target === event.currentTarget) {
                onOpen?.(item)
              }
            }}
          >
            {({ renderCell, columnId }) => <DataGridCell {...cellOf(columnId)}>{renderCell(item)}</DataGridCell>}
          </DataGridRow>
        )}
      </DataGridBody>
    </DataGrid>
  )
}
