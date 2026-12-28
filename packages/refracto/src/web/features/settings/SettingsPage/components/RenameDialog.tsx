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
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useSettingsDialogStyles } from "./settingsDialog.styles.ts"

export interface RenameDialogProps {
  title: string
  name: string
  isSaving: boolean
  onRename: (name: string) => Promise<void>
  onClose: () => void
}

export function RenameDialog({ title, name, isSaving, onRename, onClose }: RenameDialogProps) {
  const classes = useSettingsDialogStyles()
  const attempt = useAttempt()
  const [text, setText] = useState(name)
  const next = text.trim()

  async function handleRename() {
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
              <Field label="Name">
                <Input value={text} onChange={(_, { value }) => setText(value)} />
              </Field>
            </DialogContent>
            <DialogActions>
              <DialogTrigger disableButtonEnhancement>
                <Button>Cancel</Button>
              </DialogTrigger>
              <Button type="submit" appearance="primary" disabledFocusable={!next || isSaving}>
                Rename
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  )
}
