import { Button } from "@buildkitgg/shadcn/button"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Reply } from "lucide-react"
import { useState } from "react"
import { replyToComment } from "../application/postTransitions"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { useDecision } from "./useDecision"

export function Discussion({
  post,
  comment,
  channel,
  client
}: {
  post: Post
  comment: NonNullable<Post["comments"]>[number]
  channel: string
  client: boolean
}) {
  const { change, flush, account } = useOrganization()
  const { submit, reviewer } = useDecision(post)
  const [text, write] = useState("")
  const [busy, wait] = useState(false)
  const [error, fail] = useState("")

  async function reply() {
    if (!text.trim() || busy) {
      return
    }

    wait(true)
    fail("")

    try {
      if (client) {
        if (await submit({ action: "comment", replyTo: comment.at, channels: [channel], text: text.trim() })) {
          write("")
        }

        return
      }

      const added = change((w) => {
        const current = w.posts.find(
          (p) => p.id === post.id && p.reviewRound === post.reviewRound && p.revision === post.revision
        )

        return current ? replyToComment(current, comment.at, channel, w.displayName || w.name, text, new Date()) : false
      }, "Replied to a comment")

      if (added) {
        write("")
        await flush()
      } else {
        fail("This discussion changed. Refresh to read the latest replies.")
      }
    } finally {
      wait(false)
    }
  }

  const allowed = client
    ? reviewer && post.clientReview?.includes(channel) && comment.channels?.length === 1
    : account.session?.access !== "Contributor"

  return (
    <>
      {comment.replies?.map((item, i) => (
        <div className="border-l-2 pl-3 ml-2 space-y-1" key={item.at + i}>
          <small>{item.author}</small>
          <p className="whitespace-pre-wrap wrap-anywhere">{item.text}</p>
        </div>
      ))}
      {allowed && !comment.resolved && comment.channels?.includes(channel) && (
        <details>
          <summary className="text-xs text-primary cursor-pointer font-medium list-none flex items-center gap-1">
            <Reply size={14} />
            Reply
          </summary>
          <div className="mt-2 grid gap-2">
            <Textarea
              aria-label={"Reply to " + comment.author}
              value={text}
              maxLength={4000}
              disabled={busy}
              onChange={(e) => write(e.target.value)}
            />
            <small>
              {comment.private
                ? "Only your team can see this reply."
                : "Everyone reviewing this comment can see your reply."}
            </small>
            {error && <p role="alert">{error}</p>}
            <Button disabled={busy || !text.trim()} onClick={reply} size="sm">
              Send reply
            </Button>
          </div>
        </details>
      )}
    </>
  )
}
