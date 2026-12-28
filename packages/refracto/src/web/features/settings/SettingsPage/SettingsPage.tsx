import { mergeClasses } from "@fluentui/react-components"
import { useDocumentTitle } from "@mantine/hooks"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { useSize } from "../../../shared/hooks/useSize.ts"
import { AccountSettings } from "./components/Accounts/AccountSettings.tsx"
import { NotificationSettings } from "./components/Notifications/NotificationSettings.tsx"
import { OrganizationSettings } from "./components/Organization/OrganizationSettings.tsx"
import { PreferenceSettings } from "./components/Preferences/PreferenceSettings.tsx"
import { ProjectSettings } from "./components/Project/ProjectSettings.tsx"
import { ReviewSettings } from "./components/Reviews/ReviewSettings.tsx"
import { SettingsNav } from "./components/SettingsNav.tsx"
import { SettingsTabs } from "./components/SettingsTabs.tsx"
import { useSettingsPageStyles } from "./SettingsPage.styles.ts"
import { SETTINGS_PAGES } from "./settingsPages.tsx"

/** Below this, the list of pages takes too much space beside the settings. */
const NARROW_WIDTH = 900

/** What only this person sees comes first, then what holds for everyone on the team. */
export function SettingsPage() {
  const classes = useSettingsPageStyles()
  const [ref, { width }] = useSize<HTMLDivElement>()

  const [page, setPage] = useQueryState(
    "tab",
    parseAsStringLiteral(SETTINGS_PAGES).withDefault("preferences").withOptions({ history: "push" })
  )

  const isNarrow = width > 0 && width < NARROW_WIDTH
  useDocumentTitle("Settings - Refracto")

  return (
    <Page title="Settings" scope={null}>
      <div ref={ref} className={mergeClasses(classes.body, isNarrow && classes.narrow)}>
        {isNarrow ? <SettingsTabs page={page} onOpen={setPage} /> : <SettingsNav page={page} onOpen={setPage} />}
        <div key={page} className={classes.scroller}>
          <div className={classes.content}>
            {page === "preferences" && <PreferenceSettings />}
            {page === "notifications" && <NotificationSettings />}
            {page === "accounts" && <AccountSettings />}
            {page === "reviews" && <ReviewSettings />}
            {page === "project" && <ProjectSettings />}
            {page === "organization" && <OrganizationSettings />}
          </div>
        </div>
      </div>
    </Page>
  )
}
