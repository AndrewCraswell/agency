import { CircleCheck } from "lucide-react"
import { ChannelMark } from "../compose/ChannelMark"
import { plannedTime } from "../compose/plannedTime"
import { useOrganization } from "../context"
import { currentVotes } from "../domain/approval"
import type { Post } from "../domain/model"
import { firstComment } from "../domain/posts"
import { ApprovalHistory } from "./ApprovalHistory"
import { CaptionComparison } from "./CaptionComparison"
import { reviewEntryKey } from "./reviewState"

export function ClientDecisionDetails({ post }: { post: Post }) {
  const { data, account } = useOrganization()
  const votes = currentVotes(post)
  const required = post.requiredApprovals ?? 1
  const time = plannedTime(post, data.preferences)
  const reviewer = account.session?.access === "Reviewer"

  const comments =
    reviewer &&
    post.comments?.filter(
      (comment) =>
        !comment.private && comment.channels?.length && comment.channels.every((c) => post.channels.includes(c))
    )

  return (
    <div className="grid min-w-0 gap-4 border-t bg-muted/60 p-4 rounded-lg wrap-anywhere motion-safe:animate-reveal">
      <small>
        Version {post.revision}
        {time && " / " + time}
      </small>
      {post.channels.map((channel) => {
        const approvals = votes.filter((v) => v.channels?.includes(channel))
        const comment = firstComment(post, channel)

        return (
          <section key={channel} className="grid gap-2">
            <div className="flex items-center flex-wrap gap-2">
              <ChannelMark channel={channel} decorative />
              <b>{channel}</b>
              {reviewer && (post.status === "Approved" || approvals.length > 0) && (
                <small>
                  {approvals.length} of {required} {required === 1 ? "approval" : "approvals"}
                  {approvals.some((a) => a.mine) ? " including yours" : ""}
                </small>
              )}
            </div>
            <p className="whitespace-pre-wrap">{post.variants[channel] ?? post.body}</p>
            {comment && (
              <div className="grid gap-1 border-l-2 pl-3">
                <small>First comment</small>
                <p className="whitespace-pre-wrap">{comment}</p>
              </div>
            )}
            {reviewer && post.previousApproval?.[channel] && (
              <CaptionComparison post={post} active={channel} channels={[channel]} />
            )}
          </section>
        )
      })}
      {reviewer && <ApprovalHistory post={post} />}
      {comments &&
        comments.map((comment, index) => (
          <section key={reviewEntryKey(comment, index)} className="grid gap-2 border-t pt-3">
            <small>
              {comment.author} on {comment.channels?.join(", ")} /{" "}
              {new Date(comment.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </small>
            <p className="whitespace-pre-wrap">{comment.text}</p>
            {comment.replies?.map((reply, i) => (
              <div className="grid gap-1 border-l-2 pl-3" key={reviewEntryKey(reply, i)}>
                <small>{reply.author}</small>
                <p className="whitespace-pre-wrap">{reply.text}</p>
              </div>
            ))}
            {comment.resolved && (
              <small className="flex items-center gap-1 text-primary">
                <CircleCheck size={14} />
                Resolved by {comment.resolved.by}
              </small>
            )}
          </section>
        ))}
    </div>
  )
}
