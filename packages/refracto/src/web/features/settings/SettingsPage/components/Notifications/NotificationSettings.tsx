import { Alert28Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { EmailSettings, EmailTopic } from "../../../../../../review/model.ts"
import { useGetEmailSettingsQuery, useSaveEmailSettingsMutation } from "../../../../../shared/api/reviewApi.ts"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { SettingChoice } from "../SettingChoice.tsx"
import { SettingRow } from "../SettingRow.tsx"
import { SettingRows } from "../SettingRows.tsx"
import { SettingsProblem } from "../SettingsProblem.tsx"
import { EmailPreview } from "./EmailPreview.tsx"
import { EmailTopics } from "./EmailTopics.tsx"
import { useNotificationSettingsStyles } from "./NotificationSettings.styles.ts"
import { NotificationsSkeleton } from "./NotificationsSkeleton.tsx"

const paces = [
  { value: "now", label: "Right away" },
  { value: "hourly", label: "Once an hour" },
  { value: "daily", label: "Once a day, at 9:00" }
] as const

/** What reaches this person by email, with the email itself beside it. */
export function NotificationSettings() {
  const classes = useNotificationSettingsStyles()
  const save = useSave()
  const [saveEmailSettings] = useSaveEmailSettingsMutation()
  const { data: settings, error, isFetching, refetch } = useGetEmailSettingsQuery()
  const [shownTopic, setShownTopic] = useState<EmailTopic>("mention")

  if (!settings) {
    return error ? (
      <SettingsProblem icon={<Alert28Regular />} error={error} isRetrying={isFetching} onRetry={refetch} />
    ) : (
      <NotificationsSkeleton />
    )
  }

  const change = (next: Partial<EmailSettings>) =>
    void save("The change wasn’t saved", () => saveEmailSettings({ ...settings, ...next }).unwrap())

  return (
    <div className={classes.columns}>
      <div className={classes.settings}>
        <EmailTopics
          topics={settings.topics}
          shownTopic={settings.pace === "now" ? shownTopic : null}
          onShow={setShownTopic}
          onChange={(topics) => change({ topics })}
        />
        <SettingRows>
          <SettingRow title="Send it">
            <SettingChoice
              label="Send it"
              value={settings.pace}
              options={paces}
              isDisabled={settings.topics.length === 0}
              onChange={(pace) => change({ pace })}
            />
          </SettingRow>
        </SettingRows>
      </div>
      <EmailPreview settings={settings} topic={shownTopic} />
    </div>
  )
}
