import { Body1, ListItem, mergeClasses } from "@fluentui/react-components"
import { Checkmark20Regular } from "@fluentui/react-icons"
import type { ListedRepository } from "../../../../../review/model.ts"
import { GitHubLogo } from "../../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { nameOfRepository } from "../../../../shared/folders.ts"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useRepositoryPickerStyles } from "./RepositoryPicker.styles.ts"

export interface RepositoryItemProps {
  repository: ListedRepository
  isChosen: boolean
}

export function RepositoryItem({ repository: { path, changedAt }, isChosen }: RepositoryItemProps) {
  const classes = useRepositoryPickerStyles()
  const ageOf = useAge()
  const name = nameOfRepository(path)

  return (
    <ListItem
      value={path}
      aria-label={name}
      checkmark={null}
      className={mergeClasses(classes.item, isChosen && classes.chosen)}
    >
      <GitHubLogo />
      <Body1 wrap={false} truncate className={mergeClasses(classes.name, isChosen && classes.chosenName)}>
        {name}
      </Body1>
      {changedAt && <Quiet isSmall>{ageOf(changedAt)}</Quiet>}
      <span className={classes.check}>{isChosen && <Checkmark20Regular />}</span>
    </ListItem>
  )
}
