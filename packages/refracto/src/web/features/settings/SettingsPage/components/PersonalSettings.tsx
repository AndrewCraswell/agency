import { Input, Switch } from "@fluentui/react-components"
import {
  BorderOutside20Regular,
  Code20Regular,
  DarkTheme20Regular,
  FolderOpen20Regular,
  ImageSplit20Regular,
  Next20Regular
} from "@fluentui/react-icons"
import { useGetProjectQuery } from "../../../../shared/api/reviewApi.ts"
import { views } from "../../../../shared/components/ViewSwitch/views.tsx"
import { useSetting } from "../../../../shared/hooks/useSetting.ts"
import type { Editor } from "../../../../shared/state/preferences.ts"
import { usePersonalSettingsStyles } from "./PersonalSettings.styles.ts"
import { SettingChoice } from "./SettingChoice.tsx"
import { SettingRow } from "./SettingRow.tsx"

const EDITORS: readonly Editor[] = ["VS Code", "VS Code Insiders", "VS Code for the web"]

/** How the app works for this person, on this device. */
export function PersonalSettings() {
  const classes = usePersonalSettingsStyles()
  const { data: project } = useGetProjectQuery()
  const [compareView, setCompareView] = useSetting("compareView")
  const [advances, setAdvances] = useSetting("advances")
  const [outlinesChanges, setOutlinesChanges] = useSetting("outlinesChanges")
  const [editor, setEditor] = useSetting("editor")
  const [folder, setFolder] = useSetting("folder")
  const [theme, setTheme] = useSetting("theme")

  return (
    <>
      <SettingRow
        icon={<ImageSplit20Regular />}
        title="Open changes in"
        description="You can still switch on any change."
      >
        <SettingChoice
          label="Open changes in"
          value={compareView}
          options={views.map(({ view, label }) => ({ value: view, label }))}
          onChange={setCompareView}
        />
      </SettingRow>
      <SettingRow
        icon={<Next20Regular />}
        title="Go to the next change on its own"
        description="After you approve or reject."
      >
        <Switch
          aria-label="Go to the next change on its own"
          checked={advances}
          onChange={(_, { checked }) => setAdvances(checked)}
        />
      </SettingRow>
      <SettingRow
        icon={<BorderOutside20Regular />}
        title="Outline changes"
        description="Draw a line around every part that moved."
      >
        <Switch
          aria-label="Outline changes"
          checked={outlinesChanges}
          onChange={(_, { checked }) => setOutlinesChanges(checked)}
        />
      </SettingRow>
      <SettingRow icon={<Code20Regular />} title="Open code in" description="Used by “Open in VS Code” on any story.">
        <SettingChoice
          label="Open code in"
          value={editor}
          options={EDITORS.map((name) => ({ value: name, label: name }))}
          onChange={setEditor}
        />
      </SettingRow>
      <SettingRow
        icon={<FolderOpen20Regular />}
        title="Project folder"
        description="So VS Code finds the right file on this computer."
      >
        <Input
          aria-label="Project folder"
          value={folder ?? project?.folder ?? ""}
          className={classes.folder}
          onChange={(_, { value }) => setFolder(value)}
        />
      </SettingRow>
      <SettingRow
        icon={<DarkTheme20Regular />}
        title="Dark theme"
        description="Changes this app, not your screenshots."
      >
        <Switch
          aria-label="Dark theme"
          checked={theme === "dark"}
          onChange={(_, { checked }) => setTheme(checked ? "dark" : "light")}
        />
      </SettingRow>
    </>
  )
}
