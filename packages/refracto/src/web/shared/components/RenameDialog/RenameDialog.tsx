import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Field,
  Input
} from "@fluentui/react-components"
import { useState } from "react"
import { useAttempt } from "../../hooks/useAttempt.ts"
import { useRenameDialogStyles } from "./RenameDialog.styles.ts"

export interface RenameDialogProps {
  title: string
  name: string
  isSaving: boolean
  /** Says why something can't have a name. */
  findProblem?: (name: string) => string | undefined
  onRename: (name: string) => Promise<void>
  onClose: () => void
}

export function RenameDialog({ title, name, isSaving, findProblem, onRename, onClose }: RenameDialogProps) {
  const classes = useRenameDialogStyles()
  const attempt = useAttempt()
  const [text, setText] = useState(name)
  const next = text.trim()
  const problem = findProblem?.(next)

  async function handleRename() {
    if (!next || problem) {
      return
    }

    if (next === name || (await attempt(() => onRename(next)))) {
      onClose()
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void handleRename()
          }}
        >
          <DialogBody>
            <DialogTitle>{title}</DialogTitle>
            <DialogContent>
              <Field label="Name" validationMessage={problem}>
                <Input value={text} onChange={(_, { value }) => setText(value)} />
              </Field>
            </DialogContent>
            <DialogActions>
              <DialogTrigger disableButtonEnhancement>
                <Button>Cancel</Button>
              </DialogTrigger>
              <Button type="submit" appearance="primary" disabledFocusable={!next || Boolean(problem) || isSaving}>
                Rename
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  )
}
