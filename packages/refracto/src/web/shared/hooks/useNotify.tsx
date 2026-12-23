import {
  Link,
  Toast,
  ToastBody,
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
}

/** Says what just happened. A new message replaces the one before it. */
export function useNotify() {
  const { dispatchToast, dismissAllToasts } = useToastController(TOASTER_ID)

  return ({ title, body, intent = "success", onUndo }: Notice) => {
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
      </Toast>,
      { intent, timeout: TIMEOUT_MS }
    )
  }
}
