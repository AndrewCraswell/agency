import {
  Breadcrumb,
  BreadcrumbButton,
  BreadcrumbDivider,
  BreadcrumbItem,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger
} from "@fluentui/react-components"
import { Folder20Regular } from "@fluentui/react-icons"
import { Fragment, useState } from "react"
import { nameOfRepository, pathTo } from "../NewProjectPage.utils.ts"
import { useFolderDialogStyles } from "./FolderDialog.styles.ts"
import { FolderList } from "./FolderList.tsx"

export interface FolderDialogProps {
  repository: string
  /** Nothing else is there to choose from, so its button looks like one. */
  isMain: boolean
  onChoose: (folder: string) => void
}

/** Points at the folder of a Storybook that Refracto didn't find. */
export function FolderDialog({ repository, isMain, onChoose }: FolderDialogProps) {
  const classes = useFolderDialogStyles()
  const [parent, setParent] = useState("")
  /** Until someone picks a folder in the list, it is the one that is open. At first, that is the top of the repository. */
  const [chosen, setChosen] = useState<string | null>(null)

  function handleOpenFolder(folder: string) {
    setParent(folder)
    setChosen(null)
  }

  return (
    <Dialog onOpenChange={() => handleOpenFolder("")}>
      <DialogTrigger disableButtonEnhancement>
        {isMain ? (
          <Button>Choose a folder</Button>
        ) : (
          <Button appearance="subtle" icon={<Folder20Regular />}>
            Choose another folder
          </Button>
        )}
      </DialogTrigger>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>Choose the Storybook’s folder</DialogTitle>
          <DialogContent className={classes.content}>
            <Breadcrumb aria-label="Folder">
              {pathTo(parent).map((folder, index) => (
                <Fragment key={folder}>
                  {index > 0 && <BreadcrumbDivider />}
                  <BreadcrumbItem>
                    <BreadcrumbButton current={folder === parent} onClick={() => handleOpenFolder(folder)}>
                      {nameOfRepository(folder || repository)}
                    </BreadcrumbButton>
                  </BreadcrumbItem>
                </Fragment>
              ))}
            </Breadcrumb>
            <FolderList
              key={parent}
              repository={repository}
              parent={parent}
              chosen={chosen}
              onChoose={setChosen}
              onOpen={handleOpenFolder}
            />
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <DialogTrigger disableButtonEnhancement>
              <Button appearance="primary" onClick={() => onChoose(chosen ?? parent)}>
                Choose
              </Button>
            </DialogTrigger>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
