import { Button } from "@buildkitgg/shadcn/button"
import { toast } from "@buildkitgg/shadcn/toast"
import { X } from "lucide-react"
import { useState } from "react"
import { exportSelection } from "../adapters/postExport"
import { applySelection, canRemoveDraft, canRequestReview, type SelectionAction } from "../application/postSelection"
import { canEditPost } from "../compose/usePostAccess"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { canReschedule } from "../domain/scheduling"
import { download } from "../print"
import { useSurface } from "../ui/useSurface"
import { BulkLabels } from "./BulkLabels"
import { Reschedule } from "./Reschedule"

type BulkActionsProps = { posts: Post[]; onClear: () => void }

export function BulkActions({ posts, onClear }: BulkActionsProps) {
  const { change, flush, account, modals, nameOf, data } = useOrganization()
  const [pendingMove, setMoving] = useState(false)
  const { item: moving, visibility } = useSurface(pendingMove || undefined)
  const [pending, setPending] = useState(false)
  const editable = posts.every((p) => canEditPost(account.session, p.status))
  const contributor = account.session?.access === "Contributor"
  const removable = !contributor && posts.every((p) => canRemoveDraft(data, p))
  const ready = editable && posts.every((p) => canRequestReview(data, p, contributor))
  const ids = new Set(posts.map((p) => p.id))
  const count = posts.length
  const summary = count === 1 ? "1 post" : count + " posts"

  async function apply(action: SelectionAction, message: string) {
    setPending(true)
    const ok = change((w) => applySelection(w, ids, action, contributor), message)

    if (ok && (await flush())) {
      toast.add({ title: message })
      onClear()
    } else {
      toast.add({ title: "Couldn’t update the selected posts. Check your selection and try again." })
    }

    setPending(false)
  }

  async function handleDelete() {
    const names =
      posts
        .slice(0, 3)
        .map((p) => "“" + p.title + "”")
        .join(", ") + (count > 3 ? " and " + (count - 3) + " more" : "")

    if (
      await modals.confirm({
        title: count === 1 ? "Delete draft?" : "Delete " + count + " drafts?",
        confirmLabel: "Delete",
        body: "This permanently removes " + names + " and any review notes."
      })
    ) {
      await apply({ kind: "delete" }, "Deleted " + (count === 1 ? "1 draft" : count + " drafts"))
    }
  }

  return (
    <>
      <section
        aria-label="Selected posts"
        className="mx-auto min-[1281px]:mr-[calc(50%-385px)] w-full max-w-[822px] flex flex-wrap justify-between gap-1 items-center px-5 py-3.5 bg-[#133930] [&_button]:font-normal [&_button:disabled]:opacity-70 text-white shadow-sm rounded-2xl z-20 motion-safe:animate-reveal"
      >
        <div className="flex gap-1 items-center">
          <strong aria-live="polite">{count} selected</strong>
          <Button aria-label="Clear" title="Clear selection" size="icon-xs" variant="ghost" onClick={onClear}>
            <X />
          </Button>
        </div>
        <Button
          variant="ghost"
          disabled={pending || !posts.every((p) => canReschedule(p, account.session))}
          onClick={() => setMoving(true)}
        >
          Reschedule
        </Button>
        <BulkLabels
          disabled={pending || !editable}
          posts={posts}
          onChange={(name, remove) =>
            apply(
              { kind: "label", name, remove },
              (remove ? "Removed " : "Added ") + "“" + name + "” " + (remove ? "from " : "to ") + summary
            )
          }
        />
        <Button
          variant="ghost"
          aria-label="Send selected drafts for review"
          disabled={pending || !ready}
          onClick={() => apply({ kind: "review" }, "Sent " + summary + " for approval")}
        >
          Send for approval
        </Button>
        <Button
          variant="ghost"
          onClick={() => download("posts.csv", exportSelection(posts, nameOf), "text/csv;charset=utf-8")}
        >
          Export
        </Button>
        <Button variant="ghost" className="text-red-200" disabled={pending || !removable} onClick={handleDelete}>
          Delete
        </Button>
      </section>
      {moving && (
        <Reschedule visibility={visibility} posts={posts} onClose={() => setMoving(false)} onSaved={onClear} />
      )}
    </>
  )
}
