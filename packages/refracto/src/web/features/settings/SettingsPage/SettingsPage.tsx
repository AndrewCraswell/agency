import { Tab, TabList } from "@fluentui/react-components"
import { useDocumentTitle } from "@mantine/hooks"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { useGetProjectQuery } from "../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { RowsSkeleton } from "../../../shared/components/skeletons/RowsSkeleton.tsx"
import { PersonalSettings } from "./components/PersonalSettings.tsx"
import { ProjectSettings } from "./components/ProjectSettings.tsx"
import { useSettingsPageStyles } from "./SettingsPage.styles.ts"

const TABS = ["you", "project"] as const

export function SettingsPage() {
  const classes = useSettingsPageStyles()
  const { data: project, error, isFetching, refetch } = useGetProjectQuery()
  const [tab, setTab] = useQueryState("tab", parseAsStringLiteral(TABS).withDefault("you"))
  useDocumentTitle("Settings - Refracto")

  return (
    <Page title="Settings" scope="Yours, and the ones everyone shares">
      <div className={classes.content}>
        <TabList
          selectedValue={tab}
          className={classes.tabs}
          onTabSelect={(_, { value }) => setTab(value as (typeof TABS)[number])}
        >
          <Tab value="you">You</Tab>
          <Tab value="project">Project</Tab>
        </TabList>
        <div className={classes.rows}>
          {tab === "you" && <PersonalSettings />}
          {tab === "project" && project && <ProjectSettings project={project} />}
          {tab === "project" && !project && !error && <RowsSkeleton label="Loading settings" count={4} />}
          {tab === "project" && !project && error && (
            <LoadError subject="Project settings" error={error} isRetrying={isFetching} onRetry={refetch} />
          )}
        </div>
      </div>
    </Page>
  )
}
