import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger
} from "@fluentui/react-components"
import type { ProjectDetails } from "../../../../../../review/model.ts"
import { useSettingsDialogStyles } from "../settingsDialog.styles.ts"

export interface OpenToEveryoneDialogProps {
  details: ProjectDetails
  onConfirm: () => void
  onClose: () => void
}

export function OpenToEveryoneDialog({ details, onConfirm, onClose }: OpenToEveryoneDialogProps) {
  const classes = useSettingsDialogStyles()
  const { organization, repository, isPrivate } = details

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>Open it to everyone at {organization.name}?</DialogTitle>
          <DialogContent>
            They’ll see all of its pictures{isPrivate && `, also from the private repository ${repository}`}.
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <DialogTrigger disableButtonEnhancement>
              <Button appearance="primary" className={classes.confirm} onClick={onConfirm}>
                Open to everyone
              </Button>
            </DialogTrigger>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
