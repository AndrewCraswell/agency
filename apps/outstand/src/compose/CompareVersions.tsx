import { Button } from "@buildkitgg/shadcn/button"
import { CircleCheck, Settings2, TriangleAlert } from "lucide-react"
import { useOrganization } from "../context"
import { suggestedReviewChannels } from "../domain/approval"
import { channelPhotos, reviewError } from "../domain/posts"
import { ComposerHeader } from "./ComposerHeader"
import { plannedTime } from "./plannedTime"
import { Preview } from "./Preview"
import { usePostAccess } from "./usePostAccess"

export function CompareVersions() {
  const { draft: post, edit, go, settings, data } = useOrganization()
  const { contributor } = usePostAccess()
  const count = post.channels.length
  const error = reviewError(post)
  const time = plannedTime(post, data.preferences, true)
  const auto = post.scheduleAfterApproval ?? data.preferences[post.workspaceId + "Schedule after approval"] === "yes"
  const review = suggestedReviewChannels(data, post)
  const workflow = data.preferences[post.workspaceId + "Approval workflow"]

  const internal =
    contributor || (!post.skipInternalReview && workflow !== "Off" && (workflow !== "One step" || !review.length))

  const approval = internal ? "Editor approval only" : "No approval required"
  const automatic = auto && (internal || !!review.length)
  const schedule = time ? time + (automatic ? " after approval" : "") : "Unscheduled"
  const settingsLabel = !internal && !review.length ? "Approvals are off for this workspace." : ""

  return (
    <>
      <ComposerHeader />
      <main className="min-h-[calc(100vh-77px)] bg-muted">
        <div data-motion="reveal" className="mx-auto w-[90%] max-w-[1228px] py-[37px]">
          <div className="flex gap-3 items-center justify-between mb-[31px]">
            <div>
              <h1
                className="text-[27px] font-bold tracking-[-0.025em]"
                aria-label={"Check " + count + (count === 1 ? " version" : " versions")}
              >
                Check {count === 4 ? "four" : count} {count === 1 ? "version" : "versions"}
              </h1>
              <p className="text-muted-foreground text-[15px] mt-2">{schedule}</p>
            </div>
            <Button
              variant="outline"
              className="w-[173px] text-[13px] font-semibold shadow-none mb-2"
              onClick={() => edit(post, "03.10")}
            >
              <Settings2 />
              <span className="grow">Edit channels</span>
            </Button>
          </div>
          <div className="grid gap-[13px] min-[640px]:grid-cols-2 min-[1024px]:grid-cols-3 min-[1281px]:grid-cols-4">
            {post.channels.map((channel) => (
              <Preview
                post={post}
                approval={review.includes(channel) ? "Client approval required" : approval}
                key={channel}
                channel={channel}
                layout="compare"
                initialSlide={channel === "Instagram" ? Math.max(0, channelPhotos(post, channel).length - 1) : 0}
                onEdit={() => {
                  if (!contributor) {
                    settings("channel-" + post.id, channel)
                  }

                  edit(post)
                }}
              />
            ))}
          </div>
          <div
            className={
              "flex flex-wrap items-center gap-6 min-[1281px]:gap-[38px] pl-8 pr-6 py-5 mt-8 rounded-xl min-h-[99px] " +
              (error ? "bg-destructive/5" : "bg-secondary")
            }
          >
            {error ? (
              <TriangleAlert className="text-destructive" size={18} />
            ) : (
              <CircleCheck className="text-primary" size={18} />
            )}
            <div className="grow min-w-0 basis-80 wrap-anywhere">
              <h2 className="text-[17px]">
                {error ||
                  "Version " + post.revision + (internal || review.length ? " is ready for review" : " is ready")}
              </h2>
              {!error && (
                <p className="mt-2">
                  {internal && "An editor checks every version. "}
                  {review.length ? "The client approves " + new Intl.ListFormat("en").format(review) + "." : ""}
                  {settingsLabel}
                </p>
              )}
            </div>
            {!contributor && (
              <Button
                variant="outline"
                className="w-[174px] shadow-none font-semibold text-[13px]"
                onClick={() => go("13.05")}
              >
                <Settings2 />
                <span className="grow">Review settings</span>
              </Button>
            )}
          </div>
        </div>
      </main>
    </>
  )
}
