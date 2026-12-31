import { Badge } from "@buildkitgg/shadcn/badge"
import { currentVotes } from "../domain/approval"
import type { Post } from "../domain/model"
import { Status } from "../ui/Status"

export function ClientStatus({ post, channel }: { post: Post; channel?: string }) {
  const votes = currentVotes(post)
  const channels = channel ? [channel] : post.channels

  const waiting =
    post.status === "Approved" &&
    (votes.length > 0 || post.clientReview?.length) &&
    channels.some((c) => votes.filter((v) => v.channels?.includes(c)).length < (post.requiredApprovals ?? 1))

  if (!waiting) {
    return <Status post={post} />
  }

  const pending = channels.some((c) => post.clientReview?.includes(c))

  return <Badge variant="secondary">{pending ? "Your review" : "Waiting for others"}</Badge>
}
