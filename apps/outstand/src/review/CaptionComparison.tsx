import { Button } from "@buildkitgg/shadcn/button"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@buildkitgg/shadcn/dialog"
import { History } from "lucide-react"
import { ChannelMark } from "../compose/ChannelMark"
import { plannedTime } from "../compose/plannedTime"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { firstComment, reviewVersion } from "../domain/posts"
import { wordingChange } from "./reviewState"

export function CaptionChanges({ body, other, previous }: { body: string; other: string; previous?: boolean }) {
  const { before, changed, after } = wordingChange(body, other)

  return (
    <p className="whitespace-pre-wrap wrap-anywhere text-[15px] leading-6">
      {before}
      {!!changed &&
        (previous ? (
          <del className="bg-destructive/10 text-destructive">{changed}</del>
        ) : (
          <mark className="bg-secondary text-secondary-foreground font-semibold">{changed}</mark>
        ))}
      {after}
      {!body && <small>No caption</small>}
    </p>
  )
}

type ComparisonProps = { post: Post; active: string; channels: string[] }

export function CaptionComparison({ post, active, channels }: ComparisonProps) {
  const { account, data } = useOrganization()

  const publishTime = (date: string) =>
    date && (plannedTime({ ...post, date }, data.preferences) || date.replace("T", " "))

  const previous = post.previousApproval?.[active]
  const prior = previous?.details
  const actual = reviewVersion(post, active).details

  const changes = prior
    ? [
        ["Title", prior.title, actual.title],
        ["Publish time", publishTime(prior.date), publishTime(actual.date)],
        ["Location", prior.location, actual.location],
        ...Array.from({ length: Math.max(prior.descriptions.length, actual.descriptions.length) }, (_, i) => [
          "Image " + (i + 1) + " description",
          prior.descriptions[i],
          actual.descriptions[i]
        ])
      ].filter(([, a, b]) => a !== b)
    : []

  const current = post.variants[active] ?? post.body
  const nextComment = firstComment(post, active)

  if (!previous && channels.length < 2) {
    return null
  }

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            className="mt-8 w-full max-w-[203px] text-[13px] relative [&>svg]:absolute [&>svg]:left-3"
          />
        }
      >
        <History /> Compare versions
      </DialogTrigger>
      <DialogContent className="sm:max-w-[min(840px,94vw)] max-h-[85svh] overflow-auto p-7 gap-5 max-sm:p-4">
        <DialogTitle className="pr-10 text-xl wrap-anywhere">{post.title}</DialogTitle>
        {previous && (
          <section className="space-y-3">
            <h3 className="flex items-center gap-2">
              <ChannelMark channel={active} decorative />
              {active} caption
            </h3>
            {previous.caption === current ? (
              <p className="text-muted-foreground">
                The caption is unchanged since you approved version {previous.revision}.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-3 rounded-xl border p-4">
                  <b>
                    {account.demo ? "Previous version" : "You approved version"} {previous.revision}
                  </b>
                  <CaptionChanges body={previous.caption} other={current} previous />
                </div>
                <div className="space-y-3 rounded-xl border p-4">
                  <b>Version {post.revision}</b>
                  <CaptionChanges body={current} other={previous.caption} />
                </div>
              </div>
            )}
            {previous.firstComment !== nextComment && (
              <>
                <h3>First comment</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2 rounded-xl border p-4">
                    <b>Version {previous.revision}</b>
                    {previous.firstComment ? (
                      <CaptionChanges body={previous.firstComment} other={nextComment} previous />
                    ) : (
                      <p>No first comment</p>
                    )}
                  </div>
                  <div className="space-y-2 rounded-xl border p-4">
                    <b>Version {post.revision}</b>
                    {nextComment ? (
                      <CaptionChanges body={nextComment} other={previous.firstComment} />
                    ) : (
                      <p>No first comment</p>
                    )}
                  </div>
                </div>
              </>
            )}
            {changes.map(([label, old, value]) => (
              <div className="space-y-2" key={label}>
                <h3>{label}</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <p className="rounded-lg border p-3 wrap-anywhere">
                    <small>Version {previous.revision}</small>
                    <br />
                    {old || "None"}
                  </p>
                  <p className="rounded-lg bg-secondary p-3 wrap-anywhere">
                    <small>Version {post.revision}</small>
                    <br />
                    {value || "None"}
                  </p>
                </div>
              </div>
            ))}
            {previous.mediaChanged && (
              <p className="rounded-lg bg-secondary p-3">
                The media changed. Check the {active} preview before approving.
              </p>
            )}
          </section>
        )}
        {channels.length > 1 && (
          <>
            <h3>Captions and first comments in version {post.revision}</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              {channels.map((channel) => {
                const comment = firstComment(post, channel)

                return (
                  <section key={channel} className="rounded-xl border p-4 grid gap-4 content-start min-w-0">
                    <h3 className="flex items-center gap-2">
                      <ChannelMark channel={channel} decorative />
                      {channel}
                    </h3>
                    <p className="whitespace-pre-wrap wrap-anywhere text-[15px] leading-6">
                      {post.variants[channel] ?? post.body}
                    </p>
                    <div className="border-t pt-3 space-y-2">
                      <small>{comment ? "First comment" : "No first comment"}</small>
                      {comment && <p className="whitespace-pre-wrap wrap-anywhere">{comment}</p>}
                    </div>
                  </section>
                )
              })}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
