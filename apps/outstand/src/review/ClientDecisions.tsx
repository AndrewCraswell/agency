import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { ChevronDown } from "lucide-react"
import { useOrganization } from "../context"
import { currentVotes } from "../domain/approval"
import type { Post } from "../domain/model"
import { Artwork } from "../ui/Artwork"
import { Status } from "../ui/Status"
import { ApprovalHistory } from "./ApprovalHistory"
import { reviewEntryKey } from "./reviewState"

type ClientDecisionsProps = { posts: Post[]; pending: boolean; guest: boolean; onReturn: () => void }

function lastActivity(post: Post) {
  return [post.comments?.at(-1)?.at ?? "", post.approvals?.at(-1)?.at ?? ""].sort()[1]
}

export function ClientDecisions({ posts, pending, guest, onReturn }: ClientDecisionsProps) {
  const { data } = useOrganization()
  const done = guest ? "Exit review" : "Return to calendar"
  const unavailable = guest && !posts.length
  const heading = unavailable ? "No versions available" : "You’re all caught up"

  const empty = unavailable
    ? "These posts are no longer shared. Ask the team for a link to the latest versions."
    : "Posts shared for approval will appear here."

  const recent = posts.toSorted((a, b) => lastActivity(b).localeCompare(lastActivity(a)))

  return (
    <section className="grid justify-center gap-12 py-14 min-h-[calc(100svh-80px)] content-start bg-muted motion-safe:animate-reveal">
      <Card className="w-[min(592px,90vw)] py-10">
        <CardContent className="grid gap-6 px-10">
          <h1 aria-live="polite" className="text-[26px]">
            {pending ? "Review history" : heading}
          </h1>
          <p className="text-muted-foreground text-[15px]">
            {posts.length ? "Decisions and shared comments for the latest versions." : empty}
          </p>
          {posts.length > 0 && (
            <div className="pt-6 max-h-[45svh] overflow-auto">
              {recent.map((post) => {
                const votes = currentVotes(post)

                const waiting =
                  post.status === "Approved" &&
                  post.channels.some(
                    (channel) =>
                      votes.filter((v) => v.channels?.includes(channel)).length < (post.requiredApprovals ?? 1)
                  )

                return (
                  <details key={post.id} className="group">
                    <summary className="flex items-center gap-3 h-[88px] cursor-pointer rounded-lg hover:bg-muted focus-visible:outline-ring">
                      <span className="size-12 shrink-0">
                        <Artwork post={post} cover />
                      </span>
                      <span className="grid min-w-0 grow gap-1">
                        <b className="text-[15px] truncate">{post.title}</b>
                        <small className="truncate">
                          {new Intl.ListFormat("en").format(post.channels)}, v{post.revision}
                        </small>
                      </span>
                      {waiting ? (
                        <Badge variant="secondary">
                          {post.clientReview?.length ? "Your review" : "Waiting for others"}
                        </Badge>
                      ) : (
                        <Status post={post} />
                      )}
                      <ChevronDown className="size-4 text-muted-foreground group-open:rotate-180 motion-safe:transition-transform" />
                    </summary>
                    <div className="grid gap-4 border-t bg-muted/60 p-4 rounded-lg motion-safe:animate-reveal">
                      {post.channels.map((channel) => {
                        const approvals = votes.filter((v) => v.channels?.includes(channel))
                        const required = post.requiredApprovals ?? 1

                        return (
                          <div key={channel} className="grid gap-1">
                            <b>{channel}</b>
                            <small>
                              {approvals.length} of {required} approvals
                              {approvals.some((a) => a.mine) ? " including yours" : ""}
                            </small>
                            <p className="whitespace-pre-wrap wrap-anywhere">{post.variants[channel] ?? post.body}</p>
                          </div>
                        )
                      })}
                      <ApprovalHistory post={post} />
                      {post.comments
                        ?.filter((c) => !c.private)
                        .map((c, index) => (
                          <div key={reviewEntryKey(c, index)} className="grid gap-1">
                            <small>
                              {c.author} on{" "}
                              {new Date(c.at).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric"
                              })}
                            </small>
                            <p className="whitespace-pre-wrap wrap-anywhere">{c.text}</p>
                          </div>
                        ))}
                    </div>
                  </details>
                )
              })}
            </div>
          )}
          <Button className="w-full" onClick={onReturn}>
            {pending ? "Back to approvals" : done}
          </Button>
        </CardContent>
      </Card>
      <p className="text-center text-muted-foreground">Shared by {data.name}</p>
    </section>
  )
}
