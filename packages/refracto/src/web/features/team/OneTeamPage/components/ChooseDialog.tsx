import {
  Body1Strong,
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  List,
  ListItem,
  SearchBox
} from "@fluentui/react-components"
import { useState, type ReactElement } from "react"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { FolderRowsSkeleton } from "../../../../shared/components/skeletons/FolderRowsSkeleton.tsx"
import { useChooseDialogStyles } from "./ChooseDialog.styles.ts"

export interface Choice {
  id: string
  name: string
  note: string | null
  picture: ReactElement
}

export interface ChooseDialogProps {
  title: string
  /** Names the list and the field above it, such as "Find a person". */
  searchLabel: string
  action: string
  text: string
  /** What fits the text. Left out while it loads. */
  choices: readonly Choice[] | undefined
  /** For a list that is empty before anyone types. */
  nothingLeft: string
  problem: { subject: string; error: unknown; isRetrying: boolean; onRetry: () => void } | null
  isSaving: boolean
  onTextChange: (text: string) => void
  onChoose: (ids: readonly string[]) => void
  onClose: () => void
}

/** Adds several things at once. What someone chose stays chosen while they look for more. */
export function ChooseDialog(props: ChooseDialogProps) {
  const { title, searchLabel, action, text, choices, nothingLeft, problem, isSaving } = props
  const { onTextChange, onChoose, onClose } = props
  const classes = useChooseDialogStyles()
  const [chosen, setChosen] = useState<readonly string[]>([])

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>{title}</DialogTitle>
          <DialogContent className={classes.content}>
            <SearchBox
              aria-label={searchLabel}
              placeholder={searchLabel}
              value={text}
              className={classes.search}
              onChange={(_, { value }) => onTextChange(value)}
            />
            {problem && !choices && <LoadError isSmall {...problem} />}
            {!problem && !choices && <FolderRowsSkeleton label="Loading names" />}
            {choices?.length === 0 && (
              <Placeholder isSmall title={text.trim() ? `Nothing is called “${text.trim()}”` : nothingLeft} />
            )}
            {choices && choices.length > 0 && (
              <List
                aria-label={title}
                selectionMode="multiselect"
                selectedItems={[...chosen]}
                className={classes.list}
                onSelectionChange={(_, { selectedItems }) => setChosen(selectedItems.map(String))}
              >
                {choices.map(({ id, name, note, picture }) => (
                  <ListItem
                    key={id}
                    value={id}
                    aria-label={name}
                    className={classes.item}
                    checkmark={{ "aria-label": name }}
                  >
                    <span className={classes.choice}>
                      {picture}
                      <span className={classes.words}>
                        <Body1Strong className={classes.name}>{name}</Body1Strong>
                        {note && <Quiet isTruncated>{note}</Quiet>}
                      </span>
                    </span>
                  </ListItem>
                ))}
              </List>
            )}
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <Button
              appearance="primary"
              className={classes.action}
              disabledFocusable={chosen.length === 0 || isSaving}
              onClick={() => onChoose(chosen)}
            >
              {action}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
