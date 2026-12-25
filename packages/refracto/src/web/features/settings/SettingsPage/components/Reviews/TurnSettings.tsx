import type { ReviewSettings } from "../../../../../../review/model.ts"
import type { ReviewSettingsChange } from "../../../../../../review/source.ts"
import { useUpdateReviewSettingsMutation } from "../../../../../shared/api/reviewApi.ts"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { SettingChoice } from "../SettingChoice.tsx"
import { SettingRow } from "../SettingRow.tsx"
import { SettingRows } from "../SettingRows.tsx"
import { useTurnSettingsStyles } from "./TurnSettings.styles.ts"

export interface TurnSettingsProps {
  settings: ReviewSettings
}

const editors = [
  { value: "team", label: "Anyone on the team" },
  { value: "author", label: "Only the author" },
  { value: "nobody", label: "Nobody" }
] as const

const renewals = [
  { value: "always", label: "Always" },
  { value: "changed", label: "Only if theirs changed" },
  { value: "never", label: "Never" }
] as const

/** What can still change once people were asked. */
export function TurnSettings({ settings: { reviewerEditors, renewal } }: TurnSettingsProps) {
  const classes = useTurnSettingsStyles()
  const save = useSave()
  const [updateSettings] = useUpdateReviewSettingsMutation()

  const change = (next: ReviewSettingsChange) =>
    void save("The change wasn’t saved", () => updateSettings(next).unwrap())

  return (
    <Section title="During a review">
      <SettingRows>
        <SettingRow title="Who can change the reviewers">
          <SettingChoice
            label="Who can change the reviewers"
            value={reviewerEditors}
            options={editors}
            className={classes.choice}
            onChange={(value) => change({ reviewerEditors: value })}
          />
        </SettingRow>
        <SettingRow title="Ask again after new pictures">
          <SettingChoice
            label="Ask again after new pictures"
            value={renewal}
            options={renewals}
            className={classes.choice}
            onChange={(value) => change({ renewal: value })}
          />
        </SettingRow>
      </SettingRows>
    </Section>
  )
}
