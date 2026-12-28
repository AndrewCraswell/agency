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
import { useUpdateProjectMutation } from "../../../../../shared/api/reviewApi.ts"
import { useAttempt } from "../../../../../shared/hooks/useAttempt.ts"
import { useProjectDialogStyles } from "./projectDialog.styles.ts"

export interface RenameDialogProps {
  name: string
  onClose: () => void
}

export function RenameDialog({ name, onClose }: RenameDialogProps) {
  const classes = useProjectDialogStyles()
  const attempt = useAttempt()
  const [updateProject, { isLoading }] = useUpdateProjectMutation()
  const [text, setText] = useState(name)
  const next = text.trim()

  async function handleRename() {
    if (next === name || (await attempt(() => updateProject({ name: next }).unwrap()))) {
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
            <DialogTitle>Rename the project</DialogTitle>
            <DialogContent>
              <Field label="Name">
                <Input value={text} onChange={(_, { value }) => setText(value)} />
              </Field>
            </DialogContent>
            <DialogActions>
              <DialogTrigger disableButtonEnhancement>
                <Button>Cancel</Button>
              </DialogTrigger>
              <Button type="submit" appearance="primary" disabledFocusable={!next || isLoading}>
                Rename
              </Button>
            </DialogActions>
          </DialogBody>
        </form>
      </DialogSurface>
    </Dialog>
  )
}
