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
import type { ReactElement, ReactNode } from "react"
import { useConfirmDialogStyles } from "./ConfirmDialog.styles.ts"

export interface ConfirmDialogProps {
  title: string
  action: string
  /** The button that opens it. */
  trigger: ReactElement
  children: ReactNode
  onConfirm: () => void
}

export function ConfirmDialog({ title, action, trigger, children, onConfirm }: ConfirmDialogProps) {
  const classes = useConfirmDialogStyles()

  return (
    <Dialog>
      <DialogTrigger disableButtonEnhancement>{trigger}</DialogTrigger>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>{title}</DialogTitle>
          <DialogContent>{children}</DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <DialogTrigger disableButtonEnhancement>
              <Button appearance="primary" onClick={onConfirm}>
                {action}
              </Button>
            </DialogTrigger>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
