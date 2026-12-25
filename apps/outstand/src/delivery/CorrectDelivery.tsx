import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { History, TriangleAlert } from "lucide-react"
import { useState } from "react"
import { correctionError, type RecoveryTarget } from "../application/deliveryRecovery"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { captionLimit, characterCount } from "../domain/posts"
import { selectedTarget, useRecovery } from "./useRecovery"

export function CorrectDelivery({ parent }: { parent: string }) {
  const state = useOrganization()
  const target = selectedTarget(state)

  if (!target) {
    return (
      <>
        <output>Choose a failed delivery to edit. Only confirmed failures can be corrected.</output>
        <Button variant="outline" onClick={() => state.go("06.04")}>
          View publishing results
        </Button>
      </>
    )
  }

  return (
    <CorrectionForm
      key={state.draft.id + ":" + target.account.id + ":" + target.job?.attempt}
      target={target}
      parent={parent}
    />
  )
}

function CorrectionForm({ target, parent }: { target: RecoveryTarget; parent: string }) {
  const { draft, go, data } = useOrganization()
  const { channel, account, job, detail } = target
  const [source] = useState(draft)
  const article = source.format === "Article"
  const original = source.variants[channel] ?? source.body
  const [body, setBody] = useState(original)
  const [title, setTitle] = useState(source.title)
  const { status, submit, error } = useRecovery()
  const limit = captionLimit(source, channel)

  const correction = {
    channel,
    attempt: job?.attempt,
    revision: source.revision,
    body,
    title: article ? title : undefined
  }

  const changed = body !== original || title !== source.title
  const latest = data.posts.find((post) => post.id === source.id)

  const problem =
    latest?.revision !== source.revision
      ? "This post changed. Reopen it to edit the latest version."
      : changed && correctionError(source, correction)

  const live = source.channels.filter((c) => c !== channel && source.delivery?.[c]?.status === "Published")
  const pending = source.channels.filter((c) => c !== channel && source.delivery?.[c]?.status === "Failed")
  const list = new Intl.ListFormat("en-GB")
  const requiresReview = data.preferences[source.workspaceId + "Approval workflow"] !== "Off"
  const label = requiresReview ? "Send for review" : "Save correction"

  async function save() {
    const id = await submit({ correction })

    if (id) {
      go("02.09", { post: id })
    }
  }

  return (
    <>
      <div className="flex gap-4 items-center mt-5 text-base [&_img]:size-6">
        <ChannelMark channel={channel} decorative />
        <b className="wrap-anywhere">{account.name}</b>
      </div>
      <p className="mt-5 rounded-lg px-4 min-h-[46px] py-3 flex gap-3 items-center bg-amber-100/80 text-amber-900 dark:bg-amber-950 dark:text-amber-100 text-[13px]">
        <TriangleAlert size={16} className="shrink-0" />
        {detail}
      </p>
      <div className="mt-5 p-[18px] border rounded-xl grid gap-3 focus-within:border-ring">
        {article && (
          <Input
            aria-label="Article title"
            maxLength={150}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            disabled={status !== "ready"}
          />
        )}
        <Textarea
          aria-label={(article ? "Article for " : "Post for ") + channel}
          className="min-h-[150px] max-h-[40vh] shadow-none p-0 border-0 resize-none focus-visible:ring-0 md:text-base leading-[22px]"
          value={body}
          maxLength={60000}
          disabled={status !== "ready"}
          aria-invalid={!!problem}
          aria-describedby="correction-feedback"
          onChange={(event) => setBody(event.target.value)}
        />
        <small aria-live="polite" id="correction-feedback" className={problem ? "text-destructive" : undefined}>
          {problem ||
            channel + " only" + (changed && limit ? " / " + characterCount(body, channel) + " of " + limit : "")}
        </small>
      </div>
      <div className="flex gap-3 mt-4 lg:mt-12">
        <span className="size-[38px] rounded-lg text-primary bg-secondary grid place-items-center">
          <History size={16} />
        </span>
        <div className="grid gap-1">
          <h3>{requiresReview ? "Send the new version for review" : "Save a separate correction"}</h3>
          <small>Earlier approvals stay with version {source.revision}.</small>
        </div>
      </div>
      <p className="text-muted-foreground mt-4 lg:mt-14 leading-5 text-[15px]">
        {live.length > 0 && list.format(live) + (live.length === 1 ? " stays live. " : " stay live. ")}
        {pending.length > 0
          ? list.format(pending) + (pending.length === 1 ? " still needs attention." : " still need attention.")
          : "Schedule this version separately."}
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="mt-auto pt-[22px] flex gap-3 justify-end border-t [&>button]:text-[13px]">
        <Button variant="outline" className="w-[86px]" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button className="w-40" disabled={!changed || !!problem || status !== "ready"} onClick={save}>
          {status === "saving" ? "Saving…" : label}
        </Button>
      </div>
    </>
  )
}
