import { Button, SearchBox } from "@fluentui/react-components"
import { DocumentSearch32Regular } from "@fluentui/react-icons"
import { useWindowEvent } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { InlineMessage } from "../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { Placeholder } from "../../../../../shared/components/Placeholder/Placeholder.tsx"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { useCommentsPanel } from "../../../useCommentsPanel.ts"
import { useDecidedList } from "../../../useDecidedList.ts"
import { useReview } from "../../../useReview.ts"
import { CommentsPanel } from "../Comments/CommentsPanel.tsx"
import { DecidedDrawer } from "../DecidedDrawer/DecidedDrawer.tsx"
import { NotCapturedStories } from "../NotCapturedStories.tsx"
import { ReviewProgress } from "../ReviewProgress.tsx"
import { RunHeader } from "../RunHeader.tsx"
import { SubmitReview } from "../SubmitReview/SubmitReview.tsx"
import { ApproveAll } from "./ApproveAll.tsx"
import { ChangeSection } from "./ChangeSection.tsx"
import { useOverviewStyles } from "./Overview.styles.ts"
import { ReviewedMessage } from "./ReviewedMessage.tsx"
import { SelectionBar } from "./SelectionBar.tsx"

export interface OverviewProps {
  run: RunDetails
}

/** Every change in a run as a picture, those that need attention first. */
export function Overview({ run }: OverviewProps) {
  const classes = useOverviewStyles()
  const navigate = useNavigate()
  const notify = useNotify()
  const review = useReview(run)
  const comments = useCommentsPanel()
  const [, setDecidedList] = useDecidedList()
  const [search, setSearch] = useState("")
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const text = search.trim().toLowerCase()
  const groups = review.groups
    .map((group) => ({
      ...group,
      changes: group.changes.filter(({ title, subtitle }) => `${title} ${subtitle}`.toLowerCase().includes(text))
    }))
    .filter(({ changes }) => changes.length > 0)
  const selected = run.changes.filter(({ id }) => selectedIds.includes(id))
  const next = review.ordered[0]

  const openChange = ({ id: changeId }: Change) =>
    navigate({ to: "/runs/$runId/$changeId", params: { runId: run.id, changeId }, search: comments.search })

  useWindowEvent("keydown", (event) => {
    if (event.key === "Enter" && event.target === document.body && next) {
      void openChange(next)
    }
  })

  function decide(changes: readonly Change[], verdict: Verdict) {
    const undo = review.decide(changes, verdict)
    setSelectedIds([])
    notify({ title: verdict === "approved" ? "Approved" : "Rejected", onUndo: undo })
  }

  function handleSelect(changes: readonly Change[], isSelected: boolean) {
    const ids = changes.map(({ id }) => id)
    setSelectedIds((before) => [...before.filter((id) => !ids.includes(id)), ...(isSelected ? ids : [])])
  }

  async function handleMarkFlaky() {
    if (await review.markFlaky(selected, true)) {
      setSelectedIds([])
      notify({
        title: "Marked as flaky",
        body: "They won’t block pull requests.",
        onUndo: () => void review.markFlaky(selected, false)
      })
    }
  }

  return (
    <>
      <RunHeader
        run={run}
        page="overview"
        changeId={next?.id}
        actions={<SubmitReview run={run} review={review} isOpen={isSubmitting} onOpenChange={setIsSubmitting} />}
      />
      <ReviewProgress run={run} />
      <div className={classes.body}>
        <div inert={comments.isOpen && comments.isCovering} className={classes.main}>
          <div className={classes.content}>
            <ReviewedMessage run={run} />
            <div className={classes.actions}>
              <SearchBox
                placeholder="Find a change"
                aria-label="Find a change"
                value={search}
                className={classes.search}
                onChange={(_, { value }) => setSearch(value)}
              />
              {review.isLive && review.ready.length > 0 && (
                <ApproveAll unit={run.unit} review={review} onConfirm={() => decide(review.ready, "approved")} />
              )}
            </div>
            {run.note && <InlineMessage intent="info">{run.note}</InlineMessage>}
            {groups.length === 0 && (
              <Placeholder
                isSmall
                icon={<DocumentSearch32Regular />}
                title="Nothing matches"
                actions={<Button onClick={() => setSearch("")}>Clear search</Button>}
              />
            )}
            {groups.map((group) => (
              <ChangeSection
                key={group.id}
                run={run}
                review={review}
                group={group}
                selectedIds={selectedIds}
                onSelect={handleSelect}
                onOpen={openChange}
                onShowDecided={setDecidedList}
              />
            ))}
            {run.notCaptured && !text && <NotCapturedStories notCaptured={run.notCaptured} />}
          </div>
          {selected.length > 0 && (
            <SelectionBar
              changes={selected}
              unit={run.unit}
              canReject={selected.every(review.canReject)}
              canApprove={selected.every((change) => !review.findBlock(change))}
              onDecide={(verdict) => decide(selected, verdict)}
              onClear={() => setSelectedIds([])}
              onMarkFlaky={handleMarkFlaky}
            />
          )}
        </div>
        {comments.isOpen && <CommentsPanel run={run} />}
      </div>
      <DecidedDrawer run={run} review={review} />
    </>
  )
}
