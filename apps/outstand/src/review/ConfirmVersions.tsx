import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { DialogTitle } from "@buildkitgg/shadcn/dialog"
import { Label } from "@buildkitgg/shadcn/label"
import { CalendarCheck, Check, CircleCheck, Eye } from "lucide-react"
import { useState } from "react"
import { workspaceChannels } from "../application/reviewQueue"
import { plannedTime } from "../compose/plannedTime"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { channelPost, firstComment } from "../domain/posts"
import { Artwork } from "../ui/Artwork"

type ConfirmVersionsProps = {
  post: Post
  back: () => void
  viewed?: string[]
  approve?: (channels: string[]) => Promise<void>
  busy?: boolean
}

export function ConfirmVersions({ post, back, viewed = [], approve, busy }: ConfirmVersionsProps) {
  const { nameOf, data } = useOrganization()
  const channels = workspaceChannels(post)
  const [excluded, setExcluded] = useState<string[]>([])
  const selected = channels.filter((channel) => !excluded.includes(channel))

  const other =
    selected.length === channels.length ? "all " + selected.length + " versions" : selected.length + " versions"

  const plural = channels.length === 2 ? "both versions" : other
  const versions = selected.length === 1 ? "this version" : plural

  const label =
    selected.length === 0
      ? "Select a version"
      : "Approve " + (selected.length > 2 ? selected.length + " versions" : new Intl.ListFormat("en").format(selected))

  const scheduled = plannedTime(post, data.preferences)

  const afterApproval =
    post.scheduleAfterApproval && scheduled
      ? "After final approval, this post goes on the calendar if the time is still available."
      : "Your organization schedules this post after approval."

  const hint = excluded.length ? "Unselected versions stay in your queue." : afterApproval

  return (
    <section className="flex flex-col grow px-0.5">
      <header className="border-b -mx-[30px] px-[30px] pb-[26px]">
        <DialogTitle aria-live="polite" className="text-[25px] leading-8 font-semibold pr-11">
          {!selected.length ? "Choose versions to approve" : "Approve " + versions + "?"}
        </DialogTitle>
        <p className="mt-2 text-muted-foreground text-[15px]">
          {post.title} <span className="mx-2">/</span> {nameOf(post.workspaceId)}
        </p>
      </header>
      <div className="grow overflow-y-auto max-h-[50svh]">
        {channels.map((channel) => {
          const comment = firstComment(post, channel)
          const seen = viewed.includes(channel)

          return (
            <article
              key={channel}
              className={"border-b py-6 flex gap-5 items-start " + (comment ? "min-h-[242px]" : "min-h-[219px]")}
            >
              <div className="w-[84px] h-[90px] shrink-0">
                <Artwork post={channelPost(post, channel)} cover />
              </div>
              <div className="flex flex-col gap-4 grow min-w-0 self-stretch">
                <div className="flex items-center flex-wrap gap-3">
                  <Label className="min-w-[107px] text-[17px] font-semibold cursor-pointer">
                    {channels.length > 1 && (
                      <Checkbox
                        disabled={busy}
                        aria-label={"Approve " + channel + " version " + post.revision}
                        checked={selected.includes(channel)}
                        onCheckedChange={(checked) =>
                          setExcluded(checked ? excluded.filter((name) => name !== channel) : [...excluded, channel])
                        }
                      />
                    )}
                    {channel}
                  </Label>
                  <Badge variant="secondary" className="h-6 w-[87px] rounded-md">
                    Version {post.revision}
                  </Badge>
                  <span className="ml-auto flex items-center gap-2 mr-8 text-primary">
                    {seen ? <CircleCheck size={15} /> : <Eye size={15} />}
                    {seen ? "Viewed" : "Not viewed"}
                  </span>
                </div>
                <p className="whitespace-pre-line wrap-anywhere text-[15px] leading-5">
                  {post.variants[channel] ?? post.body}
                </p>
                <div className="mt-auto pb-2 space-y-1">
                  <small className="font-medium text-[13px]">{comment ? "First comment" : "No first comment"}</small>
                  {comment && <p className="whitespace-pre-wrap wrap-anywhere">{comment}</p>}
                </div>
              </div>
            </article>
          )
        })}
      </div>
      <div className="flex gap-4 mt-6 px-4 py-3.5 bg-secondary rounded-xl min-h-[83px]">
        <CalendarCheck size={18} className="mt-1 shrink-0 text-primary" />
        <div className="space-y-2">
          <h3 className="text-[15px]">{scheduled ? "Planned for " + scheduled : "No publish time yet"}</h3>
          <p>{approve ? hint : "Private preview. Sign in as a reviewer to approve."}</p>
        </div>
      </div>
      <div className="flex justify-end gap-3 mt-6">
        <Button variant="outline" className="w-[154px] text-[13px]" onClick={back} disabled={busy}>
          Back to review
        </Button>
        <Button
          className="min-w-[220px] max-w-[65%] px-4 text-[13px]"
          disabled={!approve || !selected.length || busy}
          onClick={() => approve?.(selected)}
        >
          <Check />
          <span className="truncate">{busy ? "Saving approval…" : label}</span>
        </Button>
      </div>
    </section>
  )
}
