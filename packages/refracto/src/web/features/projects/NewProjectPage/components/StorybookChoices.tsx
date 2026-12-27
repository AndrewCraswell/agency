import { Body1, Body1Strong, Button, mergeClasses, Radio, RadioGroup, SearchBox } from "@fluentui/react-components"
import { useState } from "react"
import { plural } from "../../../../../plural.ts"
import type { ProjectStorybook } from "../../../../../review/model.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { useOpenProject } from "../../../../shared/hooks/useOpenProject.ts"
import { describeFolder } from "../NewProjectPage.utils.ts"
import { useStorybookChoicesStyles } from "./StorybookChoices.styles.ts"

export interface StorybookChoicesProps {
  storybooks: readonly ProjectStorybook[]
  /** The folder of the chosen one. */
  chosen: string | null
  onChoose: (folder: string) => void
}

const MOST_WITHOUT_SEARCH = 6
const LOGO_SIZE = 28

export function StorybookChoices({ storybooks, chosen, onChoose }: StorybookChoicesProps) {
  const classes = useStorybookChoicesStyles()
  const openProject = useOpenProject()
  const [filter, setFilter] = useState("")
  const text = filter.trim().toLowerCase()
  const shown = storybooks.filter(({ name, folder }) => `${name} ${folder}`.toLowerCase().includes(text))

  return (
    <div className={classes.root}>
      {storybooks.length > MOST_WITHOUT_SEARCH && (
        <SearchBox
          placeholder="Find a Storybook"
          aria-label="Find a Storybook"
          className={classes.search}
          value={filter}
          onChange={(_, { value }) => setFilter(value)}
        />
      )}
      {shown.length === 0 && <Quiet>Nothing matches</Quiet>}
      <div className={classes.scroller}>
        <RadioGroup
          aria-label="Storybook"
          className={classes.choices}
          value={chosen ?? ""}
          onChange={(_, { value }) => onChoose(value)}
        >
          {shown.map((storybook) =>
            storybook.project ? null : (
              <Radio
                key={storybook.folder}
                value={storybook.folder}
                className={mergeClasses(classes.choice, storybook.folder === chosen && classes.chosen)}
                label={{ className: classes.labelSlot, children: describe(storybook) }}
              />
            )
          )}
        </RadioGroup>
        {shown.map((storybook) => {
          const { project, folder } = storybook

          return (
            project && (
              <div key={folder} className={classes.taken}>
                {describe(storybook)}
                <Button appearance="transparent" className={classes.open} onClick={() => openProject(project)}>
                  Open project
                </Button>
              </div>
            )
          )
        })}
      </div>
    </div>
  )

  function describe({ name, folder, storyFiles, project }: ProjectStorybook) {
    return (
      <span className={classes.label}>
        <StorybookLogo size={LOGO_SIZE} />
        <span className={classes.words}>
          <Body1Strong>{name}</Body1Strong>
          <Quiet isTruncated>{describeFolder(folder)}</Quiet>
        </span>
        {!project && storyFiles !== null && (
          <Body1 wrap={false} className={classes.storyFiles}>
            {plural(storyFiles, "story file")}
          </Body1>
        )}
      </span>
    )
  }
}
