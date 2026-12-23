import {
  Link,
  Toast,
  ToastBody,
  ToastFooter,
  ToastTitle,
  ToastTrigger,
  useToastController,
  type ToastIntent
} from "@fluentui/react-components"

export const TOASTER_ID = "app"
const TIMEOUT_MS = 6000

export interface Notice {
  title: string
  body?: string
  intent?: ToastIntent
  onUndo?: () => void
  /** Offers to do it again. The notice then stays until someone answers it. */
  onRetry?: () => void
}

/** Says what just happened. A new message replaces the one before it. */
export function useNotify() {
  const { dispatchToast, dismissAllToasts } = useToastController(TOASTER_ID)

  return ({ title, body, intent = "success", onUndo, onRetry }: Notice) => {
    dismissAllToasts()
    dispatchToast(
      <Toast>
        <ToastTitle
          action={
            <ToastTrigger>
              <Link onClick={onUndo}>{onUndo ? "Undo" : "Dismiss"}</Link>
            </ToastTrigger>
          }
        >
          {title}
        </ToastTitle>
        {body && <ToastBody>{body}</ToastBody>}
        {onRetry && (
          <ToastFooter>
            <ToastTrigger>
              <Link onClick={onRetry}>Try again</Link>
            </ToastTrigger>
          </ToastFooter>
        )}
      </Toast>,
      { intent, timeout: onRetry ? -1 : TIMEOUT_MS }
    )
  }
}
