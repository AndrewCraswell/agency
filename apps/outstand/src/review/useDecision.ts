import { toast } from "@buildkitgg/shadcn/toast"
import { useState } from "react"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"

type Decision =
  | { action: "comment"; replyTo?: string; text: string; channels: string[] }
  | { action: "changes"; text: string; channels: string[] }
  | { action: "approve"; channels: string[] }
  | { action: "approve"; batch: { post: string; channels: string[] }[] }

export function useDecision(post: Post) {
  const { account, decideReview } = useOrganization()
  const [busy, wait] = useState(false)
  const reviewer = account.session?.access === "Reviewer"

  async function submit(decision: Decision) {
    if (!reviewer || busy) {
      return false
    }

    wait(true)

    try {
      await decideReview({
        post: "batch" in decision ? decision.batch[0].post : post.id,
        text: "",
        ...decision
      })
      const titles = { approve: "Approval saved", changes: "Changes requested", comment: "Comment added" }
      toast.add({ title: titles[decision.action] })

      return true
    } catch (error) {
      toast.add({ title: error instanceof Error ? error.message : "Couldn’t save your review. Try again." })

      return false
    } finally {
      wait(false)
    }
  }

  return { busy, submit, reviewer }
}
