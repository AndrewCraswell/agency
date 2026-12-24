import { Input, Switch } from "@fluentui/react-components"
import { useGetProjectQuery } from "../../../../../shared/api/reviewApi.ts"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { views } from "../../../../../shared/components/ViewSwitch/views.tsx"
import { useCompareView } from "../../../../../shared/hooks/useCompareView.ts"
import { useSetting } from "../../../../../shared/hooks/useSetting.ts"
import type { Editor } from "../../../../../shared/state/preferences.ts"
import { PictureChoices } from "../PictureChoices.tsx"
import { SettingChoice } from "../SettingChoice.tsx"
import { SettingRow } from "../SettingRow.tsx"
import { SettingRows } from "../SettingRows.tsx"
import { usePreferenceSettingsStyles } from "./PreferenceSettings.styles.ts"
import { ThemePicture } from "./ThemePicture.tsx"
import { ViewPicture } from "./ViewPicture.tsx"

const EDITORS: readonly Editor[] = ["VS Code", "VS Code Insiders", "VS Code for the web"]

/** How the app works for this person, on this device. */
export function PreferenceSettings() {
  const classes = usePreferenceSettingsStyles()
  const { data: project } = useGetProjectQuery()
  const [compareView, setCompareView] = useCompareView()
  const [advances, setAdvances] = useSetting("advances")
  const [outlinesChanges, setOutlinesChanges] = useSetting("outlinesChanges")
  const [editor, setEditor] = useSetting("editor")
  const [folder, setFolder] = useSetting("folder")
  const [theme, setTheme] = useSetting("theme")

  return (
    <>
      <Section title="Open changes in">
        <div className={classes.parts}>
          <PictureChoices
            label="Open changes in"
            value={compareView}
            choices={views.map(({ view, label }) => ({
              value: view,
              label,
              picture: <ViewPicture view={view} outlinesChanges={outlinesChanges} />
            }))}
            pictureHeight={116}
            className={classes.views}
            onChange={setCompareView}
          />
          <SettingRows>
            <SettingRow title="Outline changes">
              <Switch
                aria-label="Outline changes"
                checked={outlinesChanges}
                onChange={(_, { checked }) => setOutlinesChanges(checked)}
              />
            </SettingRow>
            <SettingRow title="Go to the next change after you decide">
              <Switch
                aria-label="Go to the next change after you decide"
                checked={advances}
                onChange={(_, { checked }) => setAdvances(checked)}
              />
            </SettingRow>
          </SettingRows>
        </div>
      </Section>
      <Section title="Theme">
        <PictureChoices
          label="Theme"
          value={theme}
          choices={[
            {
              value: "light",
              label: "Light",
              picture: <ThemePicture theme="light" outlinesChanges={outlinesChanges} />
            },
            { value: "dark", label: "Dark", picture: <ThemePicture theme="dark" outlinesChanges={outlinesChanges} /> }
          ]}
          pictureHeight={156}
          className={classes.themes}
          onChange={setTheme}
        />
      </Section>
      <Section title="Code">
        <SettingRows>
          <SettingRow title="Open code in">
            <SettingChoice
              label="Open code in"
              value={editor}
              options={EDITORS.map((name) => ({ value: name, label: name }))}
              className={classes.control}
              onChange={setEditor}
            />
          </SettingRow>
          {editor !== "VS Code for the web" && (
            <SettingRow title="Project folder" note="On this computer">
              <Input
                aria-label="Project folder"
                value={folder ?? project?.folder ?? ""}
                className={classes.control}
                onChange={(_, { value }) => setFolder(value)}
              />
            </SettingRow>
          )}
        </SettingRows>
      </Section>
    </>
  )
}
