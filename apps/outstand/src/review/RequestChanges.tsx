import { Button } from "@buildkitgg/shadcn/button"
import { DialogTitle } from "@buildkitgg/shadcn/dialog"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Check, ShieldCheck } from "lucide-react"
import { useState } from "react"
import { workspaceChannels } from "../application/reviewQueue"
import { Preview } from "../compose/Preview"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { reviewError } from "../domain/posts"

type RequestChangesProps = {
  post: Post
  initialChannel: string
  onCancel: () => void
} & (
  | { clientView?: false }
  | { clientView: true; busy: boolean; onRequest?: (channel: string, text: string) => Promise<void> }
)

export function RequestChanges(props: RequestChangesProps) {
  const { post: draft, initialChannel, onCancel } = props
  const { data, save } = useOrganization()
  const channels = props.clientView ? workspaceChannels(draft) : draft.channels
  const busy = props.clientView && props.busy
  const [channel, setChannel] = useState(initialChannel)
  const [feedback, update] = useState<Record<string, { note: string; category: string; visibility: string }>>({})
  const current = feedback[channel] ?? { note: "", category: "Caption", visibility: "Team only" }
  const { note, category, visibility } = current

  function change(patch: Partial<typeof current>) {
    update({ ...feedback, [channel]: { ...current, ...patch } })
  }

  const [visited, visit] = useState([initialChannel])
  const other = channels.filter((c) => c !== channel)
  const reviewable = props.clientView ? !!props.onRequest && !busy : draft.status === "In review" && !reviewError(draft)

  const workspaceHint =
    props.clientView && props.onRequest
      ? "Your feedback is visible to everyone reviewing this post."
      : "Private preview. Sign in as a reviewer to request changes."

  const organizationHint =
    visibility === "Everyone" ? "Reviewers can see this feedback." : "Only your team can see this feedback."

  function submit() {
    if (props.clientView) {
      return props.onRequest?.(channel, category + " — " + note.trim())
    }

    return save(
      {
        ...draft,
        comments: [
          ...(draft.comments ?? []),
          {
            author: data.displayName || data.name,
            text: channel + " / " + category + " — " + note.trim(),
            private: visibility === "Team only",
            revision: draft.revision,
            round: draft.reviewRound,
            channels: [channel],
            at: new Date().toISOString()
          }
        ],
        status: "Changes requested"
      },
      "07.01"
    )
  }

  return (
    <div data-review-feedback className="grid min-[830px]:grid-cols-[46%_54%] grow">
      <section className="min-w-0 bg-muted py-[27px] px-6">
        <Tabs
          value={channel}
          onValueChange={(value) => {
            setChannel(value)

            if (!visited.includes(value)) {
              visit([...visited, value])
            }
          }}
        >
          <TabsList aria-label="Version" className="mx-auto w-full max-w-[418px] h-auto flex-wrap bg-foreground/4">
            {channels.map((c) => (
              <TabsTrigger key={c} value={c} className="min-h-[29px] text-[13px]">
                {visited.includes(c) && <Check className="text-primary size-3" />}
                {c}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="mt-[25px] mx-auto max-w-[424px] pt-px">
          <Preview key={channel} layout="changes" post={draft} channel={channel} />
        </div>
      </section>
      <section className="min-w-0 flex flex-col p-6 min-[1100px]:px-[49px] min-[1100px]:py-10 [&_button]:font-semibold">
        <DialogTitle className="pr-8 text-[23px] leading-7 font-bold">Request {channel} changes</DialogTitle>
        <p className="mt-[22px] text-muted-foreground">
          Leave feedback on {draft.title}, version {draft.revision}.
        </p>
        <Tabs value={category} onValueChange={(value) => change({ category: value })}>
          <TabsList
            aria-label="What should change?"
            className="bg-transparent flex-wrap h-auto p-0 w-full max-w-[488px] gap-2 mt-[30px]"
          >
            {["Caption", "Media", "Timing", "Hashtags"].map((item) => (
              <TabsTrigger
                key={item}
                value={item}
                className="h-9 border-input text-foreground data-active:bg-secondary data-active:text-secondary-foreground data-active:shadow-none"
              >
                {item}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Textarea
          aria-label="Requested changes"
          placeholder={"What should change in the " + channel + " " + category.toLowerCase() + "?"}
          maxLength={3950}
          disabled={busy}
          className="mt-[27px] h-[136px] resize-none rounded-xl p-3.5 shadow-none md:text-[15px]"
          value={note}
          onChange={(e) => change({ note: e.target.value })}
        />
        {!props.clientView && (
          <Tabs value={visibility} onValueChange={(value) => change({ visibility: value })}>
            <TabsList aria-label="Comment visibility" className="w-[249px] mt-[22px]">
              <TabsTrigger value="Everyone">Everyone</TabsTrigger>
              <TabsTrigger value="Team only">Team only</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        <small className="mt-[22px]" aria-live="polite">
          {props.clientView ? workspaceHint : organizationHint}
        </small>
        <div className="mt-auto pt-6">
          <div className="border-t -mx-4 pt-3" />
          <div className="flex gap-3 p-4 min-h-28 bg-secondary rounded-xl">
            <ShieldCheck className="text-primary mt-0.5 size-4 shrink-0" />
            <div className="space-y-3">
              <h3 className="text-[15px]">
                {other.length
                  ? new Intl.ListFormat("en").format(other) +
                    (other.length === 1 ? " stays unchanged." : " stay as they are.")
                  : "Changes for " + channel}
              </h3>
              <p>
                {props.clientView
                  ? "The organization can revise this version before you approve it."
                  : "The post will wait for edits in your organization. This note concerns the " +
                    channel +
                    " " +
                    category.toLowerCase() +
                    "."}
              </p>
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-9">
          <Button variant="outline" className="w-[86px]" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button className="w-40" disabled={!reviewable || !note.trim()} onClick={submit}>
            Request changes
          </Button>
        </div>
      </section>
    </div>
  )
}
