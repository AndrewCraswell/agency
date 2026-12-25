import { Button } from "@buildkitgg/shadcn/button"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@buildkitgg/shadcn/dialog"
import { ListChecks } from "lucide-react"
import { useState } from "react"
import { workspaceChannels } from "../application/reviewQueue"
import type { Post } from "../domain/model"
import { BatchSelection } from "./BatchSelection"
import { useDecision } from "./useDecision"

type BulkReviewProps = { queue: Post[] }

export function BulkReview({ queue }: BulkReviewProps) {
  const [open, setOpen] = useState(false)
  const { busy, reviewer, submit } = useDecision(queue[0])
  const versions = queue.map((post) => ({ ...post, channels: workspaceChannels(post) }))

  async function handleApproval(posts: Post[]) {
    const batch = posts.map((post) => ({ post: post.id, channels: post.channels }))

    if (await submit({ action: "approve", batch })) {
      setOpen(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy) {
          setOpen(value)
        }
      }}
    >
      <DialogTrigger render={<Button className="mt-auto mb-12" variant="outline" />}>
        <ListChecks />
        Review in bulk
      </DialogTrigger>
      <DialogContent className="sm:max-w-[626px] max-h-[94svh] overflow-y-auto p-7 min-h-[min(623px,90svh)] flex flex-col gap-5">
        <DialogTitle className="text-[23px] font-semibold">Approve reviewed posts</DialogTitle>
        <BatchSelection
          queue={versions}
          busy={busy}
          canApprove={(p) => !!p.channels.length}
          onApprove={reviewer ? handleApproval : undefined}
        />
      </DialogContent>
    </Dialog>
  )
}
