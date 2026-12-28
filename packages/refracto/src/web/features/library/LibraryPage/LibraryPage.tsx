import { Button } from "@fluentui/react-components"
import { DocumentSearch32Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { uniq } from "es-toolkit"
import { plural } from "../../../../plural.ts"
import { useGetComponentsQuery, useGetProjectQuery } from "../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { PictureFan } from "../../../shared/components/PictureFan/PictureFan.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { CardsSkeleton } from "../../../shared/components/skeletons/CardsSkeleton.tsx"
import { StorybookButton } from "../../../shared/components/StorybookButton/StorybookButton.tsx"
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
  const { data: components, error, isFetching, refetch } = useGetComponentsQuery()
  const filters = useLibraryFilters()
  const shown = components?.filter(filters.includes) ?? []
  useDocumentTitle("Library - Refracto")

  if (error && !components) {
    return (
      <Page title="Library">
        <LoadError subject="Your library" error={error} isRetrying={isFetching} onRetry={refetch} />
      </Page>
    )
  }

  if (components?.length === 0) {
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
        <LibraryFilters filters={filters} kinds={components && uniq(components.map(({ kind }) => kind))} />
        {!components && <CardsSkeleton label="Loading components" />}
        {components && shown.length === 0 && (
          <Placeholder
            isSmall
            icon={<DocumentSearch32Regular />}
            title="No components match"
            actions={<Button onClick={filters.clear}>Show all</Button>}
          />
        )}
        {shown.length > 0 &&
          (filters.layout === "list" ? <ComponentTable components={shown} /> : <ComponentGroups components={shown} />)}
      </div>
    </Page>
  )
}
