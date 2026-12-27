import { Body1, Button, List, ListItem, mergeClasses } from "@fluentui/react-components"
import { ChevronRight20Regular, Folder20Regular } from "@fluentui/react-icons"
import { useGetFoldersQuery } from "../../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { useFolderDialogStyles } from "./FolderDialog.styles.ts"
import { RepositoriesSkeleton } from "./NewProjectSkeleton.tsx"

export interface FolderListProps {
  repository: string
  parent: string
  chosen: string | null
  onChoose: (folder: string) => void
  /** Shows the folders inside another one. */
  onOpen: (folder: string) => void
}

export function FolderList({ repository, parent, chosen, onChoose, onOpen }: FolderListProps) {
  const classes = useFolderDialogStyles()
  const query = useGetFoldersQuery({ repository, parent }, { refetchOnFocus: false })
  const { data: folders, error, isFetching, refetch } = query

  if (error && !folders) {
    return <LoadError isSmall subject="The folders" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!folders) {
    return <RepositoriesSkeleton />
  }

  if (folders.length === 0) {
    return <Quiet>There are no folders in here.</Quiet>
  }

  return (
    <List
      aria-label="Folders"
      navigationMode="composite"
      selectionMode="single"
      className={classes.list}
      selectedItems={chosen ? [chosen] : []}
      onSelectionChange={(_, { selectedItems: [folder] }) => folder && onChoose(String(folder))}
    >
      {folders.map(({ path, name, hasFolders, hasStorybook }) => (
        <ListItem
          key={path}
          value={path}
          aria-label={hasStorybook ? `${name}, has a Storybook` : name}
          checkmark={null}
          className={mergeClasses(classes.item, path === chosen && classes.chosen)}
        >
          <Folder20Regular />
          <Body1 wrap={false} truncate className={classes.name}>
            {name}
          </Body1>
          {hasStorybook && <StorybookLogo />}
          {hasFolders ? (
            <Button
              appearance="subtle"
              aria-label={`Open ${name}`}
              icon={<ChevronRight20Regular />}
              onClick={(event) => {
                event.stopPropagation()
                onOpen(path)
              }}
            />
          ) : (
            <span className={classes.noFolders} />
          )}
        </ListItem>
      ))}
    </List>
  )
}
