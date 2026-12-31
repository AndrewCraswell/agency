import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { DialogClose } from "@buildkitgg/shadcn/dialog"
import { Label } from "@buildkitgg/shadcn/label"
import { History } from "lucide-react"
import { useState } from "react"
import type { Post } from "../domain/model"
import { channelPost, firstComment } from "../domain/posts"
import { Artwork } from "../ui/Artwork"
import { Disclosure } from "../ui/Disclosure"

type BatchSelectionProps = {
  queue: Post[]
  canApprove: (post: Post) => boolean
  onApprove?: (selection: Post[]) => Promise<void>
  busy: boolean
}

function versionKey(post: Post) {
  return JSON.stringify([post.id, post.revision, post.reviewRound, post.channels])
}

export function BatchSelection({ queue, canApprove, onApprove, busy }: BatchSelectionProps) {
  const [inspected, inspect] = useState<string[]>([])
  const [checked, setChecked] = useState<string[]>([])
  const [expanded, expand] = useState("")
  const pending = queue.filter((q) => !inspected.includes(versionKey(q)))
  const selected = queue.filter((q) => checked.includes(versionKey(q)) && canApprove(q))

  return (
    <>
      {!queue.length && <p>No posts are waiting for you.</p>}
      <p className="text-muted-foreground">
        {onApprove
          ? "Only versions you’ve opened and that haven’t changed are selected."
          : "Private preview. Sign in as a reviewer to approve these posts."}
      </p>
      <div className="grow overflow-y-auto min-h-28 max-h-[min(280px,44svh)]">
        {queue.map((q) => {
          const key = versionKey(q)
          const seen = inspected.includes(key)
          const open = expanded === key
          const label = seen ? "Reopen" : "Review"
          const eligible = canApprove(q)

          return (
            <section key={key}>
              <div className="flex items-center gap-4 min-h-[93px] pr-5">
                <Label className="grow min-w-0 gap-3">
                  <Checkbox
                    className="mr-3"
                    aria-label={"Select " + q.title + " version " + q.revision}
                    disabled={busy || !eligible || !seen}
                    checked={eligible && checked.includes(key)}
                    onCheckedChange={(v) => setChecked(v ? [...checked, key] : checked.filter((k) => k !== key))}
                  />
                  <span className="size-12 shrink-0">
                    <Artwork post={q} cover />
                  </span>
                  <span className="grid min-w-0 gap-1.5 text-[15px] font-semibold wrap-anywhere">
                    {q.title}
                    <small className="font-normal">
                      {new Intl.ListFormat("en").format(q.channels)}, v{q.revision}
                    </small>
                  </span>
                </Label>
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={"Review version " + q.revision + " of " + q.title}
                  aria-expanded={open}
                  className="min-w-20 text-xs"
                  onClick={() => {
                    expand(open ? "" : key)

                    if (!seen) {
                      inspect([...inspected, key])

                      if (eligible) {
                        setChecked([...checked, key])
                      }
                    }
                  }}
                >
                  {open ? "Close" : label}
                </Button>
              </div>
              <Disclosure open={open}>
                <div className="grid gap-3 p-3 rounded-lg bg-muted">
                  {q.channels.map((c) => (
                    <div key={c} className="flex gap-3">
                      <Artwork post={channelPost(q, c)} />
                      <div className="min-w-0">
                        <b>{c}</b>
                        <p className="whitespace-pre-wrap wrap-anywhere">{q.variants[c] ?? q.body}</p>
                        {firstComment(q, c) && (
                          <p className="whitespace-pre-wrap wrap-anywhere mt-2">First comment / {firstComment(q, c)}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </Disclosure>
            </section>
          )
        })}
      </div>
      {pending.length > 0 && (
        <p className="flex items-center gap-3 px-4 min-h-[46px] rounded-lg bg-amber-100/80 text-amber-900 dark:bg-amber-950 dark:text-amber-100 text-[13px]">
          <History size={16} />
          {pending.length === 1
            ? "Open " + pending[0].title + " before approving it."
            : pending.length + " posts still need your review."}
        </p>
      )}
      <div className="flex justify-end gap-3 mt-auto border-t pt-[22px]">
        <DialogClose render={<Button variant="outline" className="w-[86px]" disabled={busy} />}>Cancel</DialogClose>
        <Button
          className="w-40"
          disabled={!selected.length || !onApprove || busy}
          onClick={() => onApprove?.(selected)}
        >
          Approve {selected.length} {selected.length === 1 ? "post" : "posts"}
        </Button>
      </div>
    </>
  )
}
