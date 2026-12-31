import { Button } from "@buildkitgg/shadcn/button"
import { Popover, PopoverTrigger, PopoverContent, PopoverTitle } from "@buildkitgg/shadcn/popover"
import { CalendarDays, Check, Copy, History, Layers, MessageCircle } from "lucide-react"
import { usePostAccess } from "../compose/usePostAccess"
import { useOrganization } from "../context"
import { createPost } from "../domain/posts"
import { canOpen } from "../organization/access"
import { Artwork } from "../ui/Artwork"
import { Status } from "../ui/Status"
import { Channels } from "./Channels"

const list = new Intl.ListFormat("en-US", { style: "long", type: "conjunction" })

export function PostDetails({ parent }: { parent: string }) {
  const { draft: post, account, edit, go, data } = useOrganization()
  const { editable } = usePostAccess()
  const plannedLabel = post.status === "Scheduled" ? "Scheduled for" : "Planned for"
  const published = post.status === "Published"
  const canSchedule = editable && !published && canOpen("06.01", account.session)
  const approvals = [...new Set(post.approvals?.filter((a) => a.revision === post.revision).map((a) => a.name))]
  const reviewed = post.status === "Approved" || approvals.length > 0
  const review = approvals.length ? "Approved by " + list.format(approvals) : post.status

  const date = post.date ? new Date(post.date) : undefined

  const time = date
    ? date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) +
      " at " +
      date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    : "Unscheduled"

  function duplicate() {
    const { workspaceId, format, title, body, channels, asset, alt, video, variants, gallery, instagramCrops } = post
    edit({
      ...createPost(format, workspaceId, title, body),
      channels,
      asset,
      alt,
      video,
      variants,
      gallery,
      instagramCrops
    })
  }

  return (
    <article className="flex flex-col grow -mx-0.5 pt-[13px] min-w-0">
      <div className="flex justify-between items-center min-h-[25px] gap-3 pr-5">
        <Status post={post} />
        <Channels names={post.channels} limit={7} />
      </div>
      {post.asset && (
        <div className="h-[270px] mt-5">
          <Artwork post={post} cover />
        </div>
      )}
      <p className="whitespace-pre-line leading-5 break-words mt-6">{post.body}</p>
      <section className="grid gap-2 mt-3">
        <b className="text-[13px] font-medium">{published ? "Published on" : plannedLabel}</b>
        {canSchedule ? (
          <Button
            variant="outline"
            className="h-10 justify-between font-normal"
            aria-label={"Change time, " + time}
            onClick={() => edit(post, "06.01")}
          >
            {time}
            <CalendarDays />
          </Button>
        ) : (
          <p className="flex gap-2 items-center">
            <CalendarDays size={16} />
            {time}
          </p>
        )}
      </section>
      <section className="grid gap-[29px] mt-12">
        <Popover>
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                className="grid grid-cols-[38px_minmax(0,1fr)] gap-3 text-left justify-start h-auto p-0"
              />
            }
          >
            <span className="size-[38px] grid place-items-center rounded-lg bg-secondary text-secondary-foreground">
              <Layers />
            </span>
            <span className="grid gap-1">
              <b>
                {post.channels.length} {post.channels.length === 1 ? "account" : "accounts"}
              </b>
              <small className="truncate">{list.format(post.channels) || "No destinations selected"}</small>
            </span>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80">
            <PopoverTitle>Destinations</PopoverTitle>
            {post.channels.map((channel) => (
              <div className="flex gap-2 justify-between" key={channel}>
                <b>{channel}</b>
                <small>
                  {data.accounts.find((a) => a.workspaceId === post.workspaceId && a.platform === channel)?.state ??
                    "No account"}
                </small>
              </div>
            ))}
            {canOpen("06.10", account.session) && (
              <Button variant="outline" onClick={() => edit(post, "06.10")}>
                Publishing status
              </Button>
            )}
          </PopoverContent>
        </Popover>
        <div className="grid grid-cols-[38px_minmax(0,1fr)] items-center gap-3">
          <span className="size-[38px] grid place-items-center rounded-lg bg-secondary text-secondary-foreground">
            {reviewed ? <Check size={17} /> : <MessageCircle size={17} />}
          </span>
          <div className="grid gap-1">
            <b>{review}</b>
            <small>
              {post.reviewBy && post.status === "In review"
                ? "Due " +
                  new Date(post.reviewBy).toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit"
                  })
                : "Version " + post.revision}
            </small>
          </div>
        </div>
      </section>
      <div className="flex gap-3.5 mt-9 pb-5">
        <Popover>
          <PopoverTrigger render={<Button variant="outline" className="relative w-[170px]" />}>
            <History className="absolute left-3" />
            See history
          </PopoverTrigger>
          <PopoverContent align="start" className="max-h-80 w-[355px] overflow-y-auto">
            <PopoverTitle>Version {post.revision}</PopoverTitle>
            {post.history.length ? (
              post.history.map(({ body }, i) => (
                <p key={i} className="border-l-2 pl-3 whitespace-pre-line break-words">
                  {body}
                </p>
              ))
            ) : (
              <p>No earlier versions.</p>
            )}
            {post.history.length > 0 && canOpen("07.04", account.session) && (
              <Button variant="outline" onClick={() => edit(post, "07.04")}>
                Compare versions
              </Button>
            )}
          </PopoverContent>
        </Popover>
        <Button variant="outline" className="relative w-[165px]" onClick={duplicate}>
          <Copy className="absolute left-3" />
          Duplicate
        </Button>
      </div>
      <footer className="flex gap-3 justify-end border-t mt-auto pt-5">
        <Button variant="outline" className="w-[86px]" onClick={() => go(parent)}>
          Cancel
        </Button>
        {editable && (
          <Button className="w-[161px]" onClick={() => edit(post)}>
            Edit post
          </Button>
        )}
      </footer>
    </article>
  )
}
