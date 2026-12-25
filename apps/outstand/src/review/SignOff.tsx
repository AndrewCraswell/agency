import { Button } from "@buildkitgg/shadcn/button"
import { Dialog, DialogContent, DialogTrigger } from "@buildkitgg/shadcn/dialog"
import { Check } from "lucide-react"
import { useState } from "react"
import { workspaceChannels } from "../application/reviewQueue"
import type { Post } from "../domain/model"
import { ConfirmVersions } from "./ConfirmVersions"
import { RequestChanges } from "./RequestChanges"
import { useDecision } from "./useDecision"

type SignOffProps = { post: Post; viewed?: string[]; active?: string }

export function SignOff({ post, viewed, active }: SignOffProps) {
  const [confirm, showConfirm] = useState(false)
  const [changes, showChanges] = useState(false)
  const { busy, submit, reviewer } = useDecision(post)
  const channels = workspaceChannels(post)
  const label = channels.length > 2 ? channels.length + " versions" : new Intl.ListFormat("en").format(channels)

  return (
    <>
      <Dialog
        open={changes}
        onOpenChange={(open) => {
          if (!busy) {
            showChanges(open)
          }
        }}
      >
        <DialogTrigger
          render={
            <Button
              data-request=""
              aria-keyshortcuts="R"
              variant="outline"
              className="w-[165px] text-[13px]"
              disabled={busy}
            />
          }
        >
          Request changes
        </DialogTrigger>
        <DialogContent className="sm:max-w-[min(1108px,94vw)] min-h-[min(702px,90svh)] max-h-[94svh] overflow-y-auto p-0">
          <RequestChanges
            post={post}
            initialChannel={active ?? channels[0]}
            clientView
            busy={busy}
            onCancel={() => showChanges(false)}
            onRequest={
              reviewer
                ? async (channel, text) => {
                    if (await submit({ action: "changes", channels: [channel], text })) {
                      showChanges(false)
                    }
                  }
                : undefined
            }
          />
        </DialogContent>
      </Dialog>
      <Dialog
        open={confirm}
        onOpenChange={(open) => {
          if (!busy) {
            showConfirm(open)
          }
        }}
      >
        <DialogTrigger
          render={
            <Button
              data-approve=""
              aria-keyshortcuts="A"
              className="min-w-[197px] max-w-80 px-4 text-[13px]"
              disabled={busy}
            />
          }
        >
          <Check />
          <span className="truncate">Approve {label}</span>
        </DialogTrigger>
        <DialogContent className="sm:max-w-[724px] p-7 max-h-[94svh] overflow-y-auto">
          <ConfirmVersions
            post={post}
            viewed={viewed}
            busy={busy}
            back={() => showConfirm(false)}
            approve={
              reviewer
                ? async (selected) => {
                    if (await submit({ action: "approve", channels: selected })) {
                      showConfirm(false)
                    }
                  }
                : undefined
            }
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
