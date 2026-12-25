import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Separator } from "@buildkitgg/shadcn/separator"
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle } from "@buildkitgg/shadcn/sheet"
import { ExternalLink, MessageCircle, ChevronRight, BookOpen } from "lucide-react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import type { Workspace } from "../domain/model"
import { Channels } from "../planner/Channels"
import { Face } from "../ui/Face"
import type { Chat } from "./filters"

type ConversationProfileProps = { brand: Workspace; chat: Chat; choose: (chat: Chat) => void }

export function ConversationProfile({ brand, chat, choose }: ConversationProfileProps) {
  const { queries, go, select } = useOrganization()

  const earlier = queries.conversations.filter(
    (c) =>
      c.id !== chat.id &&
      !!chat.contact &&
      c.contact === chat.contact &&
      c.workspaceId === chat.workspaceId &&
      c.channel === chat.channel &&
      c.receivedAt &&
      chat.receivedAt &&
      c.receivedAt < chat.receivedAt
  )

  const channels = (kind: string) => [
    ...new Set(
      queries.conversations.flatMap((c) => (c.workspaceId === chat.workspaceId && c.kind === kind ? [c.channel] : []))
    )
  ]

  return (
    <>
      <div className="flex gap-3.5 items-center">
        <span className="[&>span]:size-[46px] [&>span]:after:hidden [&_[data-slot=avatar-fallback]]:font-semibold [&_[data-slot=avatar-fallback]]:text-xs [&_[data-slot=avatar-fallback]]:bg-indigo-50 [&_[data-slot=avatar-fallback]]:text-indigo-800">
          <Face name={chat.name} large />
        </span>
        <div className="min-w-0 truncate">
          <h3 className="text-base font-bold truncate">{chat.name}</h3>
          <small>{chat.profile?.handle ?? chat.channel + " / " + chat.kind}</small>
        </div>
      </div>
      {chat.sentiment && (
        <Badge
          className={
            "min-w-[73px] h-[25px] rounded-md " +
            (chat.sentiment === "Question"
              ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200"
              : "")
          }
          variant={chat.sentiment === "Negative" ? "destructive" : "secondary"}
        >
          {chat.sentiment}
        </Badge>
      )}
      <Sheet>
        <SheetTrigger
          render={
            <Button
              variant="outline"
              className="relative w-full shadow-none text-[13px] [&_svg]:absolute [&_svg]:left-3"
            />
          }
        >
          <ExternalLink />
          View profile
        </SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{chat.name}</SheetTitle>
          </SheetHeader>
          <div className="overflow-y-auto p-6 grid gap-6">
            <div className="flex gap-3 items-center">
              <Face name={chat.name} large />
              <ChannelMark channel={chat.channel} />
              {chat.channel} / {brand.name}
            </div>
            <h2>Conversation history</h2>
            {[chat, ...earlier].map((c) => (
              <div key={c.id} className="border rounded-xl p-4 grid gap-2">
                <div className="flex justify-between">
                  <b>{c.kind}</b>
                  <small>{c.state}</small>
                </div>
                <p className="whitespace-pre-wrap wrap-anywhere text-foreground">{c.body}</p>
                {c.receivedAt && <small>{new Date(c.receivedAt).toLocaleString()}</small>}
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>
      <dl className="grid gap-3.5 pt-1.5 pb-2 text-[13px] font-medium [&_dt]:font-normal [&_dt]:text-muted-foreground">
        <div className="flex justify-between">
          <dt>{chat.profile ? "Follows you" : "Workspace"}</dt>
          <dd>
            {chat.profile
              ? "Since " +
                new Date(chat.profile.followingSince + "T12:00").toLocaleDateString("en-US", {
                  month: "short",
                  year: "numeric"
                })
              : brand.name}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt>Conversations</dt>
          <dd>{earlier.length + 1}</dd>
        </div>
        <div className="flex justify-between">
          <dt>{chat.profile ? "Location" : "Channel"}</dt>
          <dd>{chat.profile?.location ?? chat.channel}</dd>
        </div>
      </dl>
      <Separator />
      <h3 className="text-base font-bold">Earlier conversations</h3>
      {!earlier.length && <small>No earlier messages on {chat.channel}.</small>}
      {earlier.slice(0, 2).map((c) => (
        <Button
          key={c.id}
          variant="ghost"
          className="h-auto w-full justify-start text-left gap-3 p-0! items-start [&_svg]:text-muted-foreground [&_svg]:mt-1"
          onClick={() => choose(c)}
        >
          <MessageCircle />
          <span className="grid gap-1 min-w-0 grow">
            <span className="truncate text-[13px] font-semibold">{c.subject ?? c.body}</span>
            <small>
              {c.state === "Done" ? "Resolved" : c.state}
              {c.receivedAt &&
                " / " + new Date(c.receivedAt).toLocaleDateString("en-US", { month: "long", day: "numeric" })}
            </small>
          </span>
          <ChevronRight />
        </Button>
      ))}
      <Separator className="mt-8" /> <h3 className="font-medium text-muted-foreground">Replying as</h3>
      <div className="flex items-center gap-3 text-[13px] mb-8 -mt-1">
        <Face name={brand.name} large />
        <b>{brand.name}</b>
      </div>
      <Button
        className="relative w-full [&_svg]:absolute [&_svg]:left-3 shadow-none text-[13px]"
        variant="outline"
        onClick={() => {
          select(brand.id)
          go("10.02")
        }}
      >
        <BookOpen />
        View brand voice
      </Button>
      <dl className="grid gap-4 pt-4">
        {["Comment", "Direct message"].map((kind) => {
          const names = channels(kind)

          return (
            <div className="grid grid-cols-[5.75rem_1fr] gap-2 items-center" key={kind}>
              <dt className="text-muted-foreground text-xs">{kind === "Comment" ? "Comments" : "Messages"}</dt>
              <dd>{names.length ? <Channels names={names} /> : <small>None yet</small>}</dd>
            </div>
          )
        })}
      </dl>
    </>
  )
}
