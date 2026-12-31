import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { CalendarClock, Check, History, Plus } from "lucide-react"
import { useOrganization } from "../context"
import { channelPhotos, firstComment, reviewError } from "../domain/posts"
import { reviewChannel } from "./reviewState"

export function ChangedVersion({ parent }: { parent: string }) {
  const { draft: post, edit, go } = useOrganization()
  const channel = reviewChannel(post)
  const other = post.channels.filter((c) => c !== channel)
  const caption = post.variants[channel] ?? post.body
  const previous = post.history[0]?.variants[channel] ?? post.history[0]?.body
  const added = previous && caption.startsWith(previous) && caption.slice(previous.length).trim()
  const count = channelPhotos(post, channel).length
  const comment = firstComment(post, channel)
  const reviewable = post.status === "In review" && !reviewError(post)

  const time =
    post.date &&
    new Date(post.date).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })

  return (
    <section className="flex flex-col grow pt-2 px-0.5">
      <div className="flex items-center gap-5">
        <Badge variant="secondary" className="w-[87px] h-6 rounded-md">
          Version {post.revision}
        </Badge>
        <p className="text-muted-foreground">
          {channel} / {post.status}
        </p>
      </div>
      <h3 className="mt-[30px] text-[17px]">Caption</h3>
      <p className="whitespace-pre-line wrap-anywhere mt-4 min-h-[80px] text-base leading-[21px]">
        {added ? previous : caption}
      </p>
      {previous && (
        <section className="rounded-xl mt-5 bg-secondary p-4 flex gap-3 min-h-[94px]">
          {added ? (
            <Plus size={16} className="text-primary shrink-0 mt-1" />
          ) : (
            <History size={16} className="text-primary shrink-0 mt-1" />
          )}
          <div className="space-y-3">
            <h3 className="text-primary text-[13px]">
              {added ? "Added since version " + (post.revision - 1) : "Previous shared caption"}
            </h3>
            <p className="text-base leading-[21px] whitespace-pre-line wrap-anywhere">{added || previous}</p>
          </div>
        </section>
      )}
      <p className="text-muted-foreground mt-6">
        {count ? count + (count === 1 ? " photo" : " photos") + " in this version." : "This version has no photos."}
      </p>
      {comment && <p className="mt-3 whitespace-pre-wrap wrap-anywhere">First comment / {comment}</p>}
      {other.length > 0 && (
        <div className="mt-[35px] pt-8 border-t">
          <h3 className="text-lg mb-3">Other versions</h3>
          {other.map((c) => {
            const delivery = post.delivery?.[c]
            const status = delivery?.status ?? post.status
            const warning = ["Failed", "On hold", "Changes requested"].includes(status)

            return (
              <div key={c} className="grid grid-cols-[28%_26%_1fr] items-center gap-1 py-3">
                <h3>{c}</h3>
                <span className="text-muted-foreground">Version {delivery?.revision ?? post.revision}</span>
                <span
                  className={"text-right " + (warning ? "text-amber-800 dark:text-amber-300" : "text-primary")}
                  title={delivery?.detail}
                >
                  {status}
                </span>
              </div>
            )
          })}
        </div>
      )}
      <div className="mt-auto pt-8">
        <div className="rounded-xl bg-muted p-4 flex items-start gap-3 min-h-24">
          <CalendarClock size={18} className="text-primary shrink-0 mt-1" />
          <div className="space-y-2">
            <h3 className="text-[15px]">{time ? "Planned for " + time : "Unscheduled"}</h3>
            <p className="text-muted-foreground">Review all versions together. Approval won’t publish the post.</p>
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-3 mt-[38px] pb-1.5">
        {reviewable ? (
          <Button variant="outline" className="w-[173px]" onClick={() => edit(post, "07.03")}>
            Request changes
          </Button>
        ) : (
          <Button variant="outline" onClick={() => go(parent)}>
            Back to review
          </Button>
        )}
        <Button className="w-[228px]" onClick={() => edit(post, "07.02")}>
          <Check />
          <span className="grow">
            Review {post.channels.length} {post.channels.length === 1 ? "version" : "versions"}
          </span>
        </Button>
      </div>
    </section>
  )
}
