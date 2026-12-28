import { Body1, Button, RadioGroup, SearchBox } from "@fluentui/react-components"
import { useState } from "react"
import { plural } from "../../../../../plural.ts"
import type { ProjectStorybook, ProjectSummary } from "../../../../../review/model.ts"
import { ChoiceCard } from "../../../../shared/components/ChoiceCard/ChoiceCard.tsx"
import { ChoiceLabel } from "../../../../shared/components/ChoiceCard/ChoiceLabel.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { describeFolder } from "../../../../shared/folders.ts"
import { useProjectLink } from "../../../../shared/hooks/useProjectLink.ts"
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
          // The form around it would create the project.
          onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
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
          {shown.map(({ project, folder, name, storyFiles }) =>
            project ? null : (
              <ChoiceCard
                key={folder}
                value={folder}
                isChosen={folder === chosen}
                icon={<StorybookLogo size={LOGO_SIZE} />}
                title={name}
                text={describeFolder(folder)}
                end={storyFiles !== null && <Body1 wrap={false}>{plural(storyFiles, "story file")}</Body1>}
              />
            )
          )}
        </RadioGroup>
        {shown.map(
          ({ project, folder, name }) =>
            project && (
              <div key={folder} className={classes.taken}>
                <ChoiceLabel icon={<StorybookLogo size={LOGO_SIZE} />} title={name} text={describeFolder(folder)} />
                <OpenProjectButton project={project} />
              </div>
            )
        )}
      </div>
    </div>
  )
}

function OpenProjectButton({ project }: { project: ProjectSummary }) {
  const classes = useStorybookChoicesStyles()

  return (
    <Button as="a" {...useProjectLink(project)} appearance="transparent" className={classes.open}>
      Open project
    </Button>
  )
}
