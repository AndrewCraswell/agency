import { Button } from "@fluentui/react-components"
import { DocumentSearch32Regular } from "@fluentui/react-icons"
import { useDebouncedValue, useDocumentTitle } from "@mantine/hooks"
import { useState } from "react"
import { plural } from "../../../../plural.ts"
import type { ComponentRequest } from "../../../../review/componentPages.ts"
import { useGetComponentsQuery, useGetProjectQuery } from "../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { PictureFan } from "../../../shared/components/PictureFan/PictureFan.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { CardsSkeleton } from "../../../shared/components/skeletons/CardsSkeleton.tsx"
import { StorybookButton } from "../../../shared/components/StorybookButton/StorybookButton.tsx"
import { WindowedPages, PagePlaceholder } from "../../../shared/components/WindowedPages.tsx"
import { usePageLink } from "../../../shared/hooks/usePageLink.ts"
import { ComponentGroups } from "./components/ComponentGroups.tsx"
import { ComponentTable } from "./components/ComponentTable.tsx"
import { LibraryFilters } from "./components/LibraryFilters.tsx"
import { useLibraryPageStyles } from "./LibraryPage.styles.ts"
import { useLibraryFilters } from "./useLibraryFilters.ts"

/** Every component as it looks on the main branch. */
export function LibraryPage() {
  const classes = useLibraryPageStyles()
  const runsLink = usePageLink({ to: "/runs" })
  const { data: project } = useGetProjectQuery()
  const filters = useLibraryFilters()
  const [filter] = useDebouncedValue(filters.filter, 180)
  const [sort, setSort] = useState({ column: "", descending: false })
  const onSort = (column: string, descending: boolean) => setSort({ column, descending })

  const request = {
    show: filters.show,
    kind: filters.kind ?? undefined,
    filter,
    from: 0,
    count: 24,
    ...(filters.layout === "list" ? sort : { column: "", descending: false })
  }

  const { currentData: components, error, isFetching, refetch } = useGetComponentsQuery(request)
  useDocumentTitle("Library - Refracto")

  if (error && !components) {
    return (
      <Page title="Library">
        <LoadError subject="Your library" error={error} isRetrying={isFetching} onRetry={refetch} />
      </Page>
    )
  }

  if (components?.kinds.length === 0) {
    return (
      <Page title="Library">
        <Placeholder
          picture={<PictureFan names={["card", "tabs", "dropdown"]} />}
          title="No components yet"
          actions={
            <Button as="a" appearance="primary" {...runsLink}>
              Go to runs
            </Button>
          }
        >
          Your first finished run fills this page from your Storybook.
        </Placeholder>
      </Page>
    )
  }

  return (
    <Page
      title="Library"
      scope={
        project && `${plural(project.componentCount, "component")}, ${plural(project.storyCount, "story", "stories")}`
      }
      actions={<StorybookButton />}
    >
      <div className={classes.content}>
        <LibraryFilters filters={filters} kinds={components?.kinds} />
        {!components && <CardsSkeleton label="Loading components" />}
        {components && components.total === 0 && (
          <Placeholder
            isSmall
            icon={<DocumentSearch32Regular />}
            title="No components match"
            actions={<Button onClick={filters.clear}>Show all</Button>}
          />
        )}
        {components &&
          components.total > 0 &&
          (components.total <= request.count && filters.layout === "pictures" ? (
            <ComponentGroups components={components.items} />
          ) : (
            <WindowedPages
              key={JSON.stringify(request) + filters.layout}
              count={components.total}
              pageSize={request.count}
              estimate={(size, width) =>
                filters.layout === "list"
                  ? 68 * size
                  : Math.ceil(size / Math.max(1, Math.floor((width + 20) / 256))) * 268 + 52
              }
              render={(from, _, height) => (
                <LibraryPart
                  request={{ ...request, from }}
                  height={height}
                  list={filters.layout === "list"}
                  onSort={onSort}
                />
              )}
            />
          ))}
      </div>
    </Page>
  )
}

function LibraryPart({
  request,
  height,
  list,
  onSort
}: {
  request: ComponentRequest
  height: number
  list: boolean
  onSort: (column: string, descending: boolean) => void
}) {
  const { currentData, error, isFetching, refetch } = useGetComponentsQuery(request)

  if (error) {
    return <LoadError subject="Your library" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!currentData) {
    return <PagePlaceholder height={height} />
  }

  return list ? (
    <ComponentTable components={currentData.items} sort={request} onSort={onSort} hidesHeader={request.from > 0} />
  ) : (
    <div style={{ display: "grid", gap: 20, paddingBottom: 20 }}>
      <ComponentGroups components={currentData.items} page={request.from / request.count + 1} />
    </div>
  )
}
