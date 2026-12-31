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
  hidesHeader?: boolean
  onSort?: (column: string, descending: boolean) => void
  sort?: { sortColumn: string; sortDirection: "ascending" | "descending" }
}

/** A list with columns that people can sort. A `CoverLink` in the first one covers its whole row. */
export function DataTable<Row>({ label, rows, columns, getId, sort, hidesHeader, onSort }: DataTableProps<Row>) {
  const classes = useDataTableStyles()

  const tableColumns = columns.map(({ id, label: heading, compare, render }) =>
    createTableColumn<Row>({
      columnId: id,
      ...(compare && { compare: onSort ? () => 0 : compare }),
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
      {...(onSort && {
        sortState: sort,
        onSortChange: (_, state) => onSort(String(state.sortColumn), state.sortDirection === "descending")
      })}
      getRowId={getId}
      aria-label={label}
      className={classes.table}
    >
      {!hidesHeader && (
        <DataGridHeader>
          <DataGridRow>
            {({ renderHeaderCell, columnId }) => (
              <DataGridHeaderCell {...cellOf(columnId)}>{renderHeaderCell()}</DataGridHeaderCell>
            )}
          </DataGridRow>
        </DataGridHeader>
      )}
      <DataGridBody<Row>>
        {({ item, rowId }) => (
          <DataGridRow<Row> key={rowId} className={classes.row}>
            {({ renderCell, columnId }) => (
              // The arrow keys go to the link itself, and not to the cell around it.
              <DataGridCell {...cellOf(columnId)} focusMode={columnId === columns[0]?.id ? "none" : "group"}>
                {renderCell(item)}
              </DataGridCell>
            )}
          </DataGridRow>
        )}
      </DataGridBody>
    </DataGrid>
  )
}
