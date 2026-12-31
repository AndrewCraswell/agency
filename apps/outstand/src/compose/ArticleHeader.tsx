import { Button } from "@buildkitgg/shadcn/button"
import { ChevronRight, CloudCheck, Eye, History, ListTree, Pencil } from "lucide-react"
import { directPublishing } from "../application/immediate"
import { useOrganization } from "../context"
import { approveInternally } from "../domain/approval"
import { canVote } from "../domain/approvalSteps"
import { reviewError } from "../domain/posts"
import { Face } from "../ui/Face"
import { useDraftStatus } from "./usePostAccess"

type ArticleHeaderProps = { outline?: boolean; toggleOutline?: () => void }

export function ArticleHeader({ outline, toggleOutline }: ArticleHeaderProps) {
  const { account, draft, back, save, edit, nameOf, id, data } = useOrganization()
  const { clean, contributor, afterSubmission, recovery } = useDraftStatus()
  const saveLabel = recovery?.busy ? "Saving…" : "Save draft"
  const reviewing = id === "04.04"
  const approvable = !contributor && reviewing && clean && draft.status === "In review"
  const direct = import.meta.env.DEV && !contributor && directPublishing(data, draft)
  const approved = !contributor && (draft.status === "Approved" || draft.status === "Scheduled")
  const awaitingClient = approved && !!draft.clientReview?.length
  const brand = nameOf(draft.workspaceId)

  function primary() {
    if (awaitingClient) {
      edit(draft, "07.02")
    } else if (approved || direct) {
      edit(draft, "04.05")
    } else if (approvable) {
      const next = approveInternally(data, draft, new Date(), account.email, account.session)
      void save(next, next.status === "In review" || next.clientReview?.length ? "07.02" : "04.05")
    } else if (contributor) {
      void save({ ...draft, status: "In review" }, afterSubmission)
    } else {
      edit(draft, "06.03")
    }
  }

  const reviewLabel = approvable ? "Approve article" : "Send for review"
  const next = direct ? "Publish article" : reviewLabel
  const approvedAction = awaitingClient ? "View client review" : "Schedule article"

  return (
    <header className="flex flex-wrap items-center gap-3 px-4 min-[1281px]:px-7 min-h-20 py-3 border-b whitespace-nowrap [&_button]:shadow-none">
      <Button
        variant="ghost"
        aria-label={"Back to " + brand}
        className="h-10 px-0 min-w-0 text-[15px] gap-3 [&>span:first-child]:size-9 [&_svg]:size-5"
        onClick={back}
      >
        <Face name={brand} large />
        <span className="min-w-0 truncate">{brand}</span>
      </Button>
      <ChevronRight size={14} className="text-muted-foreground min-[1281px]:ml-5" />
      <span className="text-[15px] text-muted-foreground">Blog article</span>
      <div className={reviewing ? "grow" : "grow-[0.7]"} />
      {!reviewing && (
        <>
          <Button
            variant="outline"
            className="min-[1281px]:w-[135px] text-[13px]"
            aria-expanded={outline}
            onClick={toggleOutline}
          >
            <ListTree /> <span className="grow">Outline</span>
          </Button>
          {!contributor && (
            <Button
              variant="outline"
              className="min-[1281px]:w-[135px] text-[13px]"
              onClick={() => edit(draft, "07.04")}
            >
              <History /> <span className="grow">History</span>
            </Button>
          )}
          <small className="max-[1100px]:hidden ml-1">
            {Math.max(1, Math.ceil(draft.body.split(/\s+/).length / 220))} min read
          </small>
          <div className="grow" />
        </>
      )}
      <Button
        aria-label="Save draft"
        variant={clean ? "ghost" : "outline"}
        className="min-[1281px]:mr-5 disabled:opacity-100 text-[13px]"
        disabled={clean || !draft.title.trim() || recovery?.busy || recovery?.conflict || recovery?.offline}
        onClick={() => save({ ...draft, status: "Draft" })}
      >
        {clean ? (
          <>
            <CloudCheck className="text-primary" />
            <small>Saved</small>
          </>
        ) : (
          saveLabel
        )}
      </Button>
      <Button
        variant="outline"
        className="min-[1281px]:w-[118px] text-[13px]"
        onClick={() => edit(draft, reviewing ? "04.03" : "04.04")}
      >
        {reviewing ? <Pencil /> : <Eye />} <span className="grow">{reviewing ? "Edit article" : "Preview"}</span>
      </Button>
      <Button
        className="min-[1281px]:w-48 text-[13px]"
        disabled={!!reviewError(draft) || (approvable && !canVote(draft, account.email, account.session))}
        onClick={primary}
      >
        {approved ? approvedAction : next}
      </Button>
    </header>
  )
}
