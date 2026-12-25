import { Plug, MessageSquare, AtSign, TriangleAlert, Check, Inbox, Bell, Send, FileText } from "lucide-react"

const icons = new Map(
  Object.entries({
    Accounts: <Plug size={17} />,
    Feedback: <MessageSquare size={17} />,
    Mentions: <AtSign size={17} />,
    Failed: <TriangleAlert size={17} />,
    Approvals: <Check size={17} />,
    Inbox: <Inbox size={17} />,
    Reports: <FileText size={17} />,
    Published: <Send size={17} />
  })
)

type NotificationIconProps = { kind: string; preview?: boolean }

export function NotificationIcon({ kind, preview }: NotificationIconProps) {
  const urgent = preview && (kind === "Accounts" || kind === "Failed")

  return (
    <span
      aria-hidden="true"
      className={
        "size-[38px] rounded-lg grid place-items-center shrink-0 " +
        (urgent ? "bg-red-50 text-destructive dark:bg-red-950" : "bg-secondary text-primary")
      }
    >
      {icons.get(kind) ?? <Bell size={17} />}
    </span>
  )
}
