import { Switch } from "@fluentui/react-components"
import { Accessibility20Regular, Filter20Regular, Pulse20Regular } from "@fluentui/react-icons"
import { uniq } from "es-toolkit"
import type { Project, ProjectSettings as Settings } from "../../../../../review/model.ts"
import { useSaveSettingsMutation } from "../../../../shared/api/reviewApi.ts"
import { formatPercent } from "../../../../shared/format.ts"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { ModesCard } from "./ModesCard.tsx"
import { SettingChoice } from "./SettingChoice.tsx"
import { SettingRow } from "./SettingRow.tsx"

export interface ProjectSettingsProps {
  project: Project
}

const LIMITS = [0.05, 0.1, 0.5]
const FLAKY_RUNS = [2, 3, 5]
const RECENT_RUNS = 50
const NEVER = "never"

/** The settings that everyone on the project shares. */
export function ProjectSettings({ project }: ProjectSettingsProps) {
  const attempt = useAttempt()
  const [saveSettings] = useSaveSettingsMutation()
  const { settings } = project
  const { ignoreBelowPercent, flakyAfterRuns, blocksNewIssues } = settings
  const limits = uniq([ignoreBelowPercent, ...LIMITS]).toSorted((a, b) => a - b)

  const save = (change: Partial<Settings>) => void attempt(() => saveSettings({ ...settings, ...change }).unwrap())

  return (
    <>
      <ModesCard project={project} />
      <SettingRow
        icon={<Filter20Regular />}
        title="Ignore changes smaller than"
        description="Hides noise from fonts and smoothing."
      >
        <SettingChoice
          label="Ignore changes smaller than"
          value={String(ignoreBelowPercent)}
          options={limits.map((percent) => ({
            value: String(percent),
            label: percent === 0 ? "Ignore nothing" : formatPercent(percent)
          }))}
          onChange={(value) => save({ ignoreBelowPercent: Number(value) })}
        />
      </SettingRow>
      <SettingRow
        icon={<Pulse20Regular />}
        title="Call a story flaky after"
        description="Flaky stories never block a pull request."
      >
        <SettingChoice
          label="Call a story flaky after"
          value={flakyAfterRuns === null ? NEVER : String(flakyAfterRuns)}
          options={[
            ...(flakyAfterRuns === null ? [{ value: NEVER, label: "Never" }] : []),
            ...FLAKY_RUNS.map((count) => ({ value: String(count), label: `${count} of ${RECENT_RUNS} runs` }))
          ]}
          onChange={(value) => save({ flakyAfterRuns: value === NEVER ? null : Number(value) })}
        />
      </SettingRow>
      <SettingRow
        icon={<Accessibility20Regular />}
        title="Block new accessibility issues"
        description="Issues that are already on main don’t block."
      >
        <Switch
          aria-label="Block new accessibility issues"
          checked={blocksNewIssues}
          onChange={(_, { checked }) => save({ blocksNewIssues: checked })}
        />
      </SettingRow>
    </>
  )
}
