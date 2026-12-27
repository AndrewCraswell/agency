import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Spinner
} from "@fluentui/react-components"

export interface SignOutDialogProps {
  isOpen: boolean
  isRetrying: boolean
  onClose: () => void
  onRetry: () => void
}

/** Someone who leaves a shared computer has to know that they are still signed in. */
export function SignOutDialog({ isOpen, isRetrying, onClose, onRetry }: SignOutDialogProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>You’re still signed in</DialogTitle>
          <DialogContent>Signing out didn’t work.</DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button>Cancel</Button>
            </DialogTrigger>
            <Button
              appearance="primary"
              icon={isRetrying ? <Spinner size="tiny" aria-hidden /> : undefined}
              disabledFocusable={isRetrying}
              onClick={onRetry}
            >
              Try again
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}
