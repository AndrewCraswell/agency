import {
  Body1Strong,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  SearchBox,
  useArrowNavigationGroup
} from "@fluentui/react-components"
import { xor } from "es-toolkit"
import { useState, type ReactElement } from "react"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { Quiet } from "../../../shared/components/Quiet/Quiet.tsx"
import { FolderRowsSkeleton } from "../../../shared/components/skeletons/FolderRowsSkeleton.tsx"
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
  /** What is chosen already. */
  before?: readonly string[]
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
  const { title, searchLabel, action, text, before = [], choices, nothingLeft, problem, isSaving } = props
  const { onTextChange, onChoose, onClose } = props
  const classes = useChooseDialogStyles()
  const arrowKeys = useArrowNavigationGroup({ axis: "vertical", memorizeCurrent: true })
  const [chosen, setChosen] = useState(before)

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
              <ul aria-label={title} className={classes.list} {...arrowKeys}>
                {choices.map(({ id, name, note, picture }) => (
                  <li key={id}>
                    <Checkbox
                      checked={chosen.includes(id)}
                      className={classes.item}
                      indicator={{ className: classes.box }}
                      label={
                        <span className={classes.choice}>
                          {picture}
                          <span className={classes.words}>
                            <Body1Strong className={classes.name}>{name}</Body1Strong>
                            {note && <Quiet isTruncated>{note}</Quiet>}
                          </span>
                        </span>
                      }
                      onChange={() => setChosen((ids) => xor(ids, [id]))}
                    />
                  </li>
                ))}
              </ul>
            )}
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <Button
              appearance="primary"
              className={classes.action}
              disabledFocusable={xor(chosen, before).length === 0 || isSaving}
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
