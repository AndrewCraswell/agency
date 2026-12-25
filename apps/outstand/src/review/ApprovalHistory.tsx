import { CircleCheck } from "lucide-react"
import type { Post } from "../domain/model"
import { reviewEntryKey } from "./reviewState"

type ApprovalHistoryProps = { post: Post }

export function ApprovalHistory({ post }: ApprovalHistoryProps) {
  const decisions = post.approvals?.toReversed() ?? []

  if (!decisions.length) {
    return null
  }

  return (
    <ol aria-label="Approval history" className="grid gap-3 text-sm">
      {decisions.map((vote, index) => (
        <li key={reviewEntryKey(vote, index)} className="flex items-start gap-2">
          <CircleCheck className="size-4 shrink-0 mt-0.5 text-primary" />
          <div className="grid gap-1 wrap-anywhere">
            <p>
              <b>{vote.mine ? "You" : vote.name}</b> approved{" "}
              {vote.channels?.length ? new Intl.ListFormat("en").format(vote.channels) : "this post"}
            </p>
            <small>
              Version {vote.revision}
              {vote.at && (
                <time dateTime={vote.at}>
                  {" "}
                  on{" "}
                  {new Date(vote.at).toLocaleString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    hour: "numeric",
                    minute: "2-digit"
                  })}
                </time>
              )}
            </small>
          </div>
        </li>
      ))}
    </ol>
  )
}
