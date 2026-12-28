import { Switch } from "@fluentui/react-components"
import { PhoneDesktop28Regular } from "@fluentui/react-icons"
import { uniq } from "es-toolkit"
import type { ProjectSettings as Settings } from "../../../../../../review/model.ts"
import { useGetProjectQuery, useSaveSettingsMutation } from "../../../../../shared/api/reviewApi.ts"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { formatPercent } from "../../../../../shared/format.ts"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { SettingChoice } from "../SettingChoice.tsx"
import { SettingRow } from "../SettingRow.tsx"
import { SettingRows } from "../SettingRows.tsx"
import { SettingsProblem } from "../SettingsProblem.tsx"
import { SettingsSkeleton } from "../SettingsSkeleton.tsx"
import { DeleteSection } from "./DeleteSection.tsx"
import { DetailsSection } from "./DetailsSection.tsx"
import { ModeSection } from "./ModeSection.tsx"

const LIMITS = [0.05, 0.1, 0.5]
const FLAKY_RUNS = [2, 3, 5]
const RECENT_RUNS = 50
const NEVER = "never"

/** What every run of the project captures and checks. */
export function ProjectSettings() {
  const save = useSave()
  const [saveSettings] = useSaveSettingsMutation()
  const { data: project, error, isFetching, refetch } = useGetProjectQuery()

  if (!project) {
    return error ? (
      <SettingsProblem icon={<PhoneDesktop28Regular />} error={error} isRetrying={isFetching} onRetry={refetch} />
    ) : (
      <SettingsSkeleton cardCount={4} />
    )
  }

  const { settings } = project
  const { ignoreBelowPercent, flakyAfterRuns, blocksNewIssues } = settings
  const limits = uniq([ignoreBelowPercent, ...LIMITS]).toSorted((a, b) => a - b)

  const change = (next: Partial<Settings>) =>
    void save("The change wasn’t saved", () => saveSettings({ ...settings, ...next }).unwrap())

  return (
    <>
      <DetailsSection />
      <ModeSection modes={project.modes} configFile={project.configFile} />
      <Section title="Checks">
        <SettingRows>
          <SettingRow title="Ignore changes smaller than">
            <SettingChoice
              label="Ignore changes smaller than"
              value={String(ignoreBelowPercent)}
              options={limits.map((percent) => ({
                value: String(percent),
                label: percent === 0 ? "Ignore nothing" : formatPercent(percent)
              }))}
              onChange={(value) => change({ ignoreBelowPercent: Number(value) })}
            />
          </SettingRow>
          <SettingRow title="Call a story flaky after" note="Flaky stories never block a pull request.">
            <SettingChoice
              label="Call a story flaky after"
              value={flakyAfterRuns === null ? NEVER : String(flakyAfterRuns)}
              options={[
                ...(flakyAfterRuns === null ? [{ value: NEVER, label: "Never" }] : []),
                ...FLAKY_RUNS.map((count) => ({ value: String(count), label: `${count} of ${RECENT_RUNS} runs` }))
              ]}
              onChange={(value) => change({ flakyAfterRuns: value === NEVER ? null : Number(value) })}
            />
          </SettingRow>
          <SettingRow title="Block new accessibility issues" note="Issues that are already on main don’t block.">
            <Switch
              aria-label="Block new accessibility issues"
              checked={blocksNewIssues}
              onChange={(_, { checked }) => change({ blocksNewIssues: checked })}
            />
          </SettingRow>
        </SettingRows>
      </Section>
      <DeleteSection />
    </>
  )
}
