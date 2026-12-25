import { Button } from "@buildkitgg/shadcn/button"
import { SheetClose } from "@buildkitgg/shadcn/sheet"
import { Check, Clock, History } from "lucide-react"
import { useState } from "react"
import { restoreWording } from "../application/draftRecovery"
import { useOrganization } from "../context"
import { ApprovalHistory } from "./ApprovalHistory"
import { CaptionChanges } from "./CaptionComparison"
import { changedExcerpt } from "./reviewState"

export function VersionHistory() {
  const { draft, edit } = useOrganization()

  const [selected, select] = useState(0)
  const previous = draft.history[selected]
  const revision = draft.revision - selected - 1

  return (
    <>
      <div className="pt-5 space-y-3">
        <h2>{draft.title}</h2>
        <small aria-live="polite">
          {previous === undefined
            ? "Version " + draft.revision
            : "Shared caption, version " + revision + " to " + draft.revision}
        </small>
      </div>
      {previous !== undefined ? (
        <>
          <section
            key={revision}
            className="border p-4 rounded-xl divide-y mt-2 min-h-[204px] space-y-4 motion-safe:animate-reveal"
          >
            {[
              [previous, draft.body, "Previous wording"],
              [draft.body, previous, "Current wording"]
            ].map(([body, other, label]) => (
              <div key={label} className="space-y-2 first:pb-5 last-of-type:pb-2">
                <small className={label === "Previous wording" ? "text-destructive" : "text-primary"}>{label}</small>
                <p
                  className={
                    label === "Previous wording"
                      ? "text-destructive text-[15px] wrap-anywhere"
                      : "text-primary text-[15px] wrap-anywhere"
                  }
                >
                  {changedExcerpt(body, other)}
                </p>
              </div>
            ))}
            <details>
              <summary className="cursor-pointer text-muted-foreground focus-visible:outline-ring">
                Read both versions
              </summary>
              <h3 className="mt-4">Version {revision}</h3>
              <CaptionChanges body={previous} other={draft.body} previous />
              <h3 className="mt-4">Version {draft.revision}</h3>
              <CaptionChanges body={draft.body} other={previous} />
            </details>
          </section>
          <section className="grid gap-2 mt-5" aria-label="Version history">
            <div className="flex gap-3 items-center h-16">
              <span className="rounded-full bg-secondary p-1 text-primary">
                <Clock size={12} />
              </span>
              <div>
                <h3>Version {draft.revision}</h3>
                <small>{draft.status === "In review" ? "Waiting for approval" : draft.status}</small>
              </div>
            </div>
            {draft.history.map((body, i) => (
              <Button
                key={i}
                variant="ghost"
                aria-pressed={i === selected}
                className="relative h-[70px] min-w-0 -ml-2 px-2 text-left justify-start gap-3 aria-pressed:text-primary before:absolute before:w-px before:bg-border before:left-[18px] before:-top-5 before:h-10"
                onClick={() => select(i)}
              >
                <span className="rounded-full bg-muted p-1 text-primary">
                  <Check size={12} />
                </span>
                <span className="grid gap-1 min-w-0">
                  <span>Version {draft.revision - i - 1}</span>
                  <small className="truncate">{changedExcerpt(body, draft.body)}</small>
                </span>
              </Button>
            ))}
          </section>
          <p className="bg-secondary text-secondary-foreground rounded-lg py-3 px-4 flex items-center gap-3 text-[13px] min-h-[46px]">
            <History className="size-4 shrink-0" />
            The new draft keeps your current media.
          </p>
        </>
      ) : (
        <>
          <p className="whitespace-pre-line wrap-anywhere">{draft.body}</p>
          <small>No earlier versions.</small>
        </>
      )}
      {!!draft.approvals?.length && (
        <details className="space-y-4">
          <summary className="cursor-pointer text-primary font-medium">Approval history</summary>
          <ApprovalHistory post={draft} />
        </details>
      )}
      <div className="mt-auto pt-5 border-t flex justify-end gap-3">
        <SheetClose render={<Button variant="outline" className="w-[86px]" />}>Cancel</SheetClose>
        {previous !== undefined && (
          <Button className="w-40" onClick={() => edit(restoreWording(draft, previous))}>
            Restore as draft
          </Button>
        )}
      </div>
    </>
  )
}
