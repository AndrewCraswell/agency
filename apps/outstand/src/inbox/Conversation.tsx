import { Alert, AlertTitle, AlertDescription } from "@buildkitgg/shadcn/alert"
import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle } from "@buildkitgg/shadcn/sheet"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { ArrowLeft, Lock, Clock, Check, Inbox, UserRound, ExternalLink, Send, Sparkles } from "lucide-react"
import { useState, useRef, useEffect } from "react"
import { updateConversation } from "../application/conversations"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { recordSampleMessage } from "../domain/conversation"
import type { Organization } from "../domain/model"
import { Artwork } from "../ui/Artwork"
import { ConversationProfile } from "./ConversationProfile"
import { ReplyTools, NoteTools, RewriteDraft } from "./ReplyTools"

type Chat = Organization["conversations"][number]

const actions = [
  ["Open", Inbox],
  ["Later", Clock],
  ["Done", Check]
] as const

function messageTime(when: string, now: Date) {
  const date = new Date(when)

  const day =
    now.toDateString() === date.toDateString()
      ? "Today"
      : date.toLocaleDateString("en-US", { month: "short", day: "numeric" })

  return day + " at " + date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
}

type ConversationProps = {
  chat: Chat
  move: (chat: Chat, to: Chat["state"]) => void
  choose: (chat: Chat) => void
  reading: boolean
  onBack: () => void
}

export function Conversation({ chat, move, choose, reading, onBack }: ConversationProps) {
  const { id, queries, change, go, edit, account, now } = useOrganization()
  const [incoming, setIncoming] = useState("")
  const [note, setNote] = useState("")
  const [internal, mode] = useState(id === "08.03")
  const field = useRef<HTMLTextAreaElement>(null)
  const history = useRef<HTMLDivElement>(null)
  const latest = chat.followUps?.at(-1)
  useEffect(() => {
    const node = history.current

    if (node && latest?.direction) {
      node.scrollTop = node.scrollHeight
    }
  }, [latest?.direction, latest?.receivedAt, reading])
  const brand = queries.workspaces.find((c) => c.id === chat.workspaceId)
  const post = queries.posts.find((p) => p.id === chat.post)

  function update(values: Partial<Pick<Chat, "reply" | "notes">>) {
    return change((w) => updateConversation(w, chat.id, values))
  }

  function addNote() {
    if (note.trim() && update({ notes: [...chat.notes, note.trim()] })) {
      setNote("")
    }
  }

  if (!brand) {
    return null
  }

  const profile = <ConversationProfile chat={chat} choose={choose} brand={brand} />

  return (
    <>
      <section
        aria-label="Conversation"
        className={"flex flex-col min-h-0 min-w-0 " + (reading ? "" : "max-lg:hidden")}
      >
        <div className="border-b px-3 sm:px-5 min-h-[85px] py-3 sm:py-4 flex flex-wrap items-center gap-2.5">
          <Button
            className="lg:hidden"
            variant="ghost"
            size="icon-sm"
            aria-label="Back to conversations"
            onClick={onBack}
          >
            <ArrowLeft />
          </Button>
          <div className="grow min-w-0 wrap-anywhere max-lg:basis-[calc(100%-3rem)]" aria-live="polite">
            <h2 className="font-bold text-[19px]">{chat.name}</h2>
            <small>{chat.kind === "Comment" ? "Public " + chat.channel + " comment" : chat.channel + " message"}</small>
          </div>
          <Sheet>
            <SheetTrigger
              render={
                <Button
                  size="sm"
                  variant="outline"
                  className="min-[1152px]:hidden h-9 max-lg:flex-1 lg:w-28 text-[13px] shadow-none"
                />
              }
            >
              <UserRound />
              Profile
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Profile</SheetTitle>
              </SheetHeader>
              <div className="px-6 space-y-5 overflow-y-auto">{profile}</div>
            </SheetContent>
          </Sheet>
          {actions.map(
            ([state, Icon]) =>
              state !== chat.state && (
                <Button
                  key={state}
                  className="relative lg:[&_svg]:absolute lg:[&_svg]:left-3 lg:pl-8! lg:min-w-[90px] lg:last:min-w-[95px] max-lg:flex-1 h-9 shadow-none text-[13px]"
                  size="sm"
                  variant={state === "Done" ? "secondary" : "outline"}
                  onClick={() => move(chat, state)}
                >
                  <Icon />
                  {state === "Open" ? "Reopen" : state}
                </Button>
              )
          )}
        </div>
        <div
          key={chat.id}
          ref={history}
          className={
            "motion-safe:animate-reveal flex-1 space-y-[17px] max-[1281px]:space-y-3.5 overflow-y-auto px-5 pb-4 " +
            (post ? "pt-3.5" : "pt-1.5")
          }
        >
          {post && (
            <Button
              className="h-auto w-full justify-start gap-3.5 max-[1281px]:gap-7 p-[9px]! shadow-none rounded-2xl items-start"
              variant="outline"
              onClick={() => edit(post, "09.17")}
            >
              <span className="size-16 max-[1281px]:size-[50px] shrink-0">
                <Artwork post={post} cover />
              </span>
              <span className="grid gap-1.5 text-left min-w-0">
                <span className="truncate text-[13px] font-semibold">{post.title}</span>
                <span className="text-primary text-xs">View {chat.channel} post</span>
              </span>
              <ExternalLink className="ml-auto mt-4 mr-3 text-muted-foreground" />
            </Button>
          )}
          <div>
            {chat.kind === "Direct message" && (
              <Badge
                variant="secondary"
                className="mb-0.5 w-[138px] h-[25px] rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200"
              >
                Private message
              </Badge>
            )}
            <div className="grid gap-2.5 max-w-[91%]">
              <div className="flex gap-2 items-baseline">
                {chat.receivedAt && <small>{messageTime(chat.receivedAt, now)}</small>}
              </div>
              <p className="text-[14.5px] rounded-xl bg-muted px-3.5 py-3 leading-5 min-h-[81px] max-[1281px]:min-h-[72px] wrap-anywhere whitespace-pre-wrap">
                {chat.body}
              </p>
            </div>
          </div>
          {chat.notes.map((n, i) => (
            <Alert
              key={i}
              className="bg-orange-100/80 border-0 min-h-[99px] max-[1281px]:min-h-[86px] p-3.5 pt-3 rounded-xl text-amber-800 dark:bg-amber-950 dark:text-amber-50 content-start gap-y-2"
            >
              <Lock />
              <AlertTitle className="text-xs">Team only</AlertTitle>
              <AlertDescription className="col-start-1! col-span-full text-foreground whitespace-pre-wrap wrap-anywhere">
                {n}
              </AlertDescription>
            </Alert>
          ))}
          {chat.followUps?.map((item, index) => {
            const outgoing = item.direction === "outbound"

            return (
              <div
                key={item.receivedAt + index}
                className={outgoing ? "grid gap-2 max-w-[91%] ml-auto justify-items-end" : "grid gap-2 max-w-[91%]"}
              >
                <small>
                  {outgoing && "You (sample reply) "}
                  <time dateTime={item.receivedAt}>
                    {new Date(item.receivedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                  </time>
                </small>
                <p
                  className={
                    "rounded-xl min-h-[63px] px-3.5 py-3 wrap-anywhere whitespace-pre-wrap " +
                    (outgoing ? "rounded-tr-sm bg-secondary text-secondary-foreground" : "bg-muted")
                  }
                >
                  {item.body}
                </p>
              </div>
            )
          })}
          {account.demo && chat.followUps?.some((m) => m.direction === "outbound") && (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault()

                if (
                  change(
                    (w) => recordSampleMessage(w, chat.id, incoming, "inbound", new Date().toISOString()),
                    "Added a sample message"
                  )
                ) {
                  setIncoming("")
                  choose({ ...chat, state: "Open" })
                }
              }}
            >
              <Input
                className="flex-1 min-w-36"
                aria-label="Sample incoming message"
                value={incoming}
                placeholder={"Message from " + chat.name}
                maxLength={60000}
                onChange={(e) => setIncoming(e.target.value)}
              />
              <Button variant="outline" type="submit" disabled={!incoming.trim()}>
                Simulate response
              </Button>
            </form>
          )}
        </div>
        <div
          className={
            "space-y-[11px] max-[1281px]:space-y-2 m-3 sm:m-5 mt-0 sm:mt-0 p-3.5 pt-[11px] rounded-2xl border " +
            (internal ? "bg-amber-50/60 dark:bg-amber-950" : "")
          }
        >
          <div className="flex justify-between items-center">
            <Tabs value={internal ? "note" : "reply"} onValueChange={(v) => mode(v === "note")}>
              <TabsList aria-label="Message visibility" className="w-[min(263px,70vw)] -ml-1 [&_button]:text-[13px]">
                <TabsTrigger value="reply">{chat.kind === "Comment" ? "Reply publicly" : "Message"}</TabsTrigger>
                <TabsTrigger value="note">Team only</TabsTrigger>
              </TabsList>
            </Tabs>
            <ChannelMark channel={chat.channel} />
          </div>
          <div
            key={internal ? "note" : "reply"}
            data-motion="reveal"
            className={
              "flex items-center gap-2 text-[13px] font-medium min-h-7 " +
              (internal ? "text-amber-900 dark:text-amber-100" : "text-primary")
            }
          >
            {internal ? (
              <>
                <Lock size={16} /> Only your team can see this note
              </>
            ) : (
              <>
                <Sparkles size={16} />
                <span className="grow text-[13px] wrap-anywhere">
                  {chat.autoReply?.state === "Review" ? "Review required" : "Private draft for " + brand.name}
                </span>
                <RewriteDraft
                  chat={chat}
                  workspaceId={chat.workspaceId}
                  channel={chat.channel}
                  key={chat.id}
                  compact
                  value={chat.reply}
                  onApply={(reply) => update({ reply })}
                />
              </>
            )}
          </div>
          {chat.pendingReply && (
            <output className="text-xs">
              {chat.pendingReply.state === "Failed"
                ? "Reply failed. Check the connected account, then retry."
                : "Reply queued for local delivery."}
            </output>
          )}
          {!internal && chat.autoReply?.state === "Review" && (
            <small className="block">
              {chat.autoReply.matched} matched this post’s rule. Approve or discard the reply in review.
            </small>
          )}
          {!internal &&
            chat.autoReply?.state === "Dismissed" &&
            chat.autoReply.sequence !== chat.lastSequence &&
            !!chat.reply && <small className="block">A new message arrived. Check your draft before replying.</small>}
          <Textarea
            ref={field}
            maxLength={60000}
            key={chat.id + String(internal)}
            aria-label={internal ? "Private note" : "Reply"}
            className="min-h-[104px] max-[1281px]:min-h-[60px] max-h-40 resize-none border-0 shadow-none p-0 leading-5"
            placeholder={internal ? "Write a private note" : "Reply as " + brand.name}
            value={internal ? note : chat.reply}
            onChange={(e) => (internal ? setNote(e.target.value) : update({ reply: e.target.value }))}
            onKeyDown={(e) => {
              if (internal && e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                addNote()
              }
            }}
          />
          <div className="flex justify-between items-center gap-2 pt-3.5 border-t">
            {internal ? (
              <>
                <NoteTools value={note} onChange={setNote} field={field} />
                <Button
                  className="w-[143px] text-[13px] relative [&_svg]:absolute [&_svg]:left-3 pl-10!"
                  disabled={!note.trim()}
                  onClick={addNote}
                >
                  <Lock /> Add note
                </Button>
              </>
            ) : (
              <>
                <ReplyTools chat={chat} />
                <Button
                  className="w-[143px] text-[13px] relative [&_svg]:absolute [&_svg]:left-3 pl-10!"
                  disabled={!chat.reply.trim()}
                  onClick={() => {
                    go("06.09", { conversation: chat.id })
                  }}
                >
                  <Send /> Review draft
                </Button>
              </>
            )}
          </div>
        </div>
      </section>
      <aside
        key={chat.id}
        aria-label="Contact profile"
        data-motion="panel"
        className="max-[1152px]:hidden overflow-y-auto space-y-6 px-5 pt-[26px] pb-4"
      >
        {profile}
      </aside>
    </>
  )
}
