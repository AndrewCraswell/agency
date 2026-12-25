import { Button } from "@buildkitgg/shadcn/button"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { Initials } from "../ui/Face"
import type { Chat } from "./filters"

function age(when: string, now: Date) {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(when)) / 60000))

  if (minutes < 1) {
    return "Now"
  }

  if (minutes < 60) {
    return minutes + " min ago"
  }

  const hours = Math.floor(minutes / 60)

  if (hours < 24) {
    return hours === 1 ? "1 hour ago" : hours + " hours ago"
  }

  if (hours < 48) {
    return "Yesterday"
  }

  return Math.floor(hours / 24) + " days ago"
}

const sentimentColors = {
  Neutral: "text-muted-foreground",
  Negative: "text-destructive",
  Question: "text-indigo-700 dark:text-indigo-300",
  Positive: "text-primary"
}

const colors = [
  "[&_[data-slot=avatar-fallback]]:bg-amber-100 dark:[&_[data-slot=avatar-fallback]]:bg-amber-900",
  "[&_[data-slot=avatar-fallback]]:bg-indigo-50 dark:[&_[data-slot=avatar-fallback]]:bg-indigo-900",
  "[&_[data-slot=avatar-fallback]]:bg-emerald-50 dark:[&_[data-slot=avatar-fallback]]:bg-emerald-900",
  "[&_[data-slot=avatar-fallback]]:bg-secondary"
]

type ConversationRowProps = { chat: Chat; active: boolean; reveal: boolean; onSelect: () => void }

export function ConversationRow({ chat, active, reveal, onSelect }: ConversationRowProps) {
  const { now, data, nameOf } = useOrganization()
  const latest = chat.followUps?.at(-1)
  const when = latest?.receivedAt ?? chat.receivedAt
  const color = colors[Array.from(chat.name).reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % colors.length]
  const text = latest?.direction ? latest.body : (chat.subject ?? latest?.body ?? chat.body)

  return (
    <Button
      className="h-auto min-h-[78px] w-full min-w-0 items-start justify-start py-2 px-2 gap-3 rounded-[10px] text-foreground font-normal"
      variant={active ? "secondary" : "ghost"}
      aria-current={active}
      ref={
        reveal
          ? (node) => {
              node?.scrollIntoView({ block: "nearest" })
            }
          : undefined
      }
      onClick={onSelect}
    >
      <span
        className={
          "flex flex-col gap-2.5 items-center pt-0.5 [&_[data-slot=avatar-fallback]]:font-semibold [&_[data-slot=avatar-fallback]]:text-[11px] [&_[data-slot=avatar]]:after:hidden " +
          color
        }
      >
        <Initials name={chat.name} large />
        {chat.state === "Open" && <span className="size-[7px] rounded-full bg-primary" />}
      </span>
      <span className="grid gap-[3px] min-w-0 flex-1 text-left">
        <span className="flex gap-2 justify-between items-center pr-1">
          <strong className="truncate font-semibold text-[13px]">{chat.name}</strong>
          <ChannelMark channel={chat.channel} />
        </span>
        <span className="truncate text-[13px] text-muted-foreground leading-[18px]">
          {chat.autoReply?.state === "Review" && <strong className="text-primary mr-2">Needs approval</strong>}
          {latest?.direction === "outbound" && "You: "}
          {text}
        </span>
        <span className="flex items-center gap-2 font-medium">
          <small className="flex min-w-0 grow gap-2">
            {when && (
              <time className="shrink-0" dateTime={when}>
                {age(when, now)}
              </time>
            )}
            {!data.selected && <span className="truncate">{nameOf(chat.workspaceId)}</span>}
          </small>
          {chat.sentiment && (
            <small className={"shrink-0 text-right pr-1 " + sentimentColors[chat.sentiment]}>{chat.sentiment}</small>
          )}
        </span>
      </span>
    </Button>
  )
}
