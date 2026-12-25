import { Button } from "@buildkitgg/shadcn/button"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { MessageCircle, Undo2 } from "lucide-react"
import { useRef, useState } from "react"
import { dismissReply, queueReply, saveReply } from "../application/conversations"
import { messagesForReply } from "../application/replySuggestions"
import { useOrganization } from "../context"
import { recordSampleMessage } from "../domain/conversation"
import { canSchedule } from "../domain/identity"
import { RewriteDraft } from "./ReplyTools"

export function ReviewReply() {
  const { data, conversationId, queries, go, change, account, flush } = useOrganization()

  const selected = queries.conversations.find((c) => c.id === (conversationId ?? data.preferences.selectedConversation))

  const t = conversationId
    ? selected
    : (selected ?? queries.conversations.find((c) => c.reply) ?? queries.conversations[0])

  const field = useRef<HTMLTextAreaElement>(null)
  const [reply, setReply] = useState(t?.reply ?? "")
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState("")
  const [previous, setPrevious] = useState("")
  const [reviewing] = useState({ id: t?.id, sequence: t?.lastSequence, messages: t?.followUps?.length })

  if (!t) {
    return (
      <p>
        {conversationId
          ? "This conversation is unavailable. Close this panel and select another conversation."
          : "No conversations yet."}
      </p>
    )
  }

  const post = queries.posts.find((p) => p.id === t.post)
  const key = "resolve-reply-" + t.id
  const resolve = data.preferences[key] === "yes"
  const approval = t.autoReply?.state === "Review"

  const stale =
    reviewing.id !== t.id || reviewing.sequence !== t.lastSequence || reviewing.messages !== t.followUps?.length

  const unavailable = stale || saving || !canSchedule(account.session)

  async function finish(updated: boolean) {
    if (!updated) {
      setFailure("This conversation changed. Reopen it and check the latest message.")

      return
    }

    setSaving(true)
    setFailure("")

    try {
      if ((await flush()) && reviewing.id) {
        go("08.01", { conversation: reviewing.id })
      } else {
        setFailure("Couldn’t save the reply. Copy your text and refresh to check the conversation.")
      }
    } finally {
      setSaving(false)
    }
  }

  function dismiss() {
    if (previous) {
      setReply(previous)
      setPrevious("")
    } else {
      setPrevious(reply)
      setReply("")
      field.current?.focus()
    }
  }

  return (
    <>
      <div className="flex items-center gap-3 pt-[18px] mb-[18px]">
        <span className="size-[38px] grid place-items-center bg-secondary text-primary rounded-lg">
          <MessageCircle size={18} />
        </span>
        <div>
          <h3>
            {t.channel} {t.kind.toLowerCase()}
          </h3>
          <small>{post ? "On " + post.title : t.name}</small>
        </div>
      </div>
      <section
        aria-label={"Message from " + t.name}
        className="rounded-2xl border min-h-24 max-h-52 overflow-auto px-4 py-3 leading-5 wrap-anywhere whitespace-pre-wrap"
      >
        {messagesForReply(t).map((text, index) => (
          <p className="not-first:mt-2" key={index}>
            {text}
          </p>
        ))}
      </section>
      <div className="grid gap-2 sm:mt-9 sm:mb-10">
        <small>Reply to {t.name}. Only your team sees drafts. Live sending is off.</small>
        {approval && (
          <small className="text-primary">
            {t.autoReply?.matched} matched the rule on version {t.autoReply?.revision}. This reply needs your approval.
          </small>
        )}
        {stale && (
          <p role="alert" className="text-destructive">
            The conversation changed. Close this review and check the latest message.
          </p>
        )}
      </div>
      <h2 className="mb-3 font-bold">Suggested reply</h2>
      <Textarea
        ref={field}
        className="min-h-28 sm:min-h-[172px] p-4 rounded-2xl leading-5 border-border resize-none shadow-none"
        maxLength={60000}
        disabled={unavailable}
        aria-label="Reply draft"
        placeholder="Write your reply"
        value={reply}
        onChange={(e) => {
          setReply(e.target.value)
          setPrevious("")
        }}
      />
      <div className="mt-6 grid grid-cols-2 gap-4 pr-6 max-sm:mt-1 max-sm:pr-0">
        <RewriteDraft
          chat={t}
          workspaceId={t.workspaceId}
          channel={t.channel}
          value={reply}
          onApply={(text) => {
            setReply(text)
            setPrevious("")
          }}
        />
        {approval ? (
          <Button
            variant="outline"
            disabled={unavailable}
            onClick={() => finish(change((w) => dismissReply(w, t.id), "Discarded a rule reply"))}
          >
            Discard reply
          </Button>
        ) : (
          <Button variant="outline" onClick={dismiss} disabled={!reply && !previous}>
            {previous ? (
              <>
                <Undo2 />
                Restore
              </>
            ) : (
              "Dismiss"
            )}
          </Button>
        )}
      </div>
      <footer className="mt-auto border-t pt-5 -mx-7 px-7 [&_button]:text-[13px]">
        {failure && (
          <p role="alert" className="mb-3 text-destructive">
            {failure}
          </p>
        )}
        {saving && <output className="block mb-3 text-muted-foreground">Saving reply…</output>}
        <div className="flex flex-wrap gap-2 justify-end max-sm:flex-col max-sm:[&_button]:w-full">
          {!account.demo && t.accountId && (
            <Button
              disabled={unavailable || !!failure || !reply.trim() || t.pendingReply?.state === "Queued"}
              onClick={() => finish(change((w) => queueReply(w, t.id, reply, resolve), "Queued a test reply"))}
            >
              {approval && "Approve test reply"}
              {!approval && (t.pendingReply?.state === "Failed" ? "Retry test reply" : "Send test reply")}
            </Button>
          )}
          {account.demo && (
            <Button
              variant="secondary"
              disabled={unavailable || !!failure || !reply.trim()}
              onClick={() =>
                finish(
                  change(
                    (w) => recordSampleMessage(w, t.id, reply, "outbound", new Date().toISOString()),
                    "Added a sample reply"
                  )
                )
              }
            >
              Simulate reply
            </Button>
          )}
          <Button className="w-[86px]" variant="outline" disabled={saving} onClick={() => go("08.01")}>
            Cancel
          </Button>
          <Button
            className="min-w-40"
            disabled={unavailable || !reply.trim()}
            onClick={() => finish(change((w) => saveReply(w, t.id, reply, resolve), "Saved a reply draft"))}
          >
            {resolve ? "Save and mark done" : "Save reply"}
          </Button>
        </div>
      </footer>
    </>
  )
}
