import { Button, SearchBox } from "@fluentui/react-components"
import { Checkmark20Regular, DocumentSearch32Regular } from "@fluentui/react-icons"
import { useWindowEvent } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import { sumBy } from "es-toolkit"
import { useState } from "react"
import { plural } from "../../../../../../plural.ts"
import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { CardGrid } from "../../../../../shared/components/CardGrid/CardGrid.tsx"
import { ConfirmDialog } from "../../../../../shared/components/ConfirmDialog/ConfirmDialog.tsx"
import { InlineMessage } from "../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { Placeholder } from "../../../../../shared/components/Placeholder/Placeholder.tsx"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { useReview } from "../../../useReview.ts"
import { ReviewProgress } from "../ReviewProgress.tsx"
import { RunHeader } from "../RunHeader.tsx"
import { SubmitReviewDialog } from "../SubmitReviewDialog/SubmitReviewDialog.tsx"
import { ChangeCard } from "./ChangeCard.tsx"
import { cardSizes } from "./ChangeCard.utils.ts"
import { useOverviewStyles } from "./Overview.styles.ts"
import { SelectionBar } from "./SelectionBar.tsx"

export interface OverviewProps {
  run: RunDetails
}

const WIDE_CARD = 340

/** Every change in a run as a picture, those that need attention first. */
export function Overview({ run }: OverviewProps) {
  const classes = useOverviewStyles()
  const navigate = useNavigate()
  const notify = useNotify()
  const review = useReview(run)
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
  const readySize = sumBy(review.ready, ({ size }) => size)
  const count = run.unit === "screenshot" ? plural(readySize, "screenshot") : plural(readySize, "story", "stories")

  const openChange = ({ id: changeId }: Change) =>
    navigate({ to: "/runs/$runId/$changeId", params: { runId: run.id, changeId } })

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

  return (
    <>
      <RunHeader
        run={run}
        page="overview"
        changeId={next?.id}
        actions={
          review.isLive && (
            <SubmitReviewDialog run={run} review={review} isOpen={isSubmitting} onOpenChange={setIsSubmitting} />
          )
        }
      />
      <ReviewProgress run={run} />
      <div className={classes.content}>
        <div className={classes.actions}>
          <SearchBox
            placeholder="Find a change"
            aria-label="Find a change"
            value={search}
            className={classes.search}
            onChange={(_, { value }) => setSearch(value)}
          />
          {review.isLive && review.ready.length > 0 && (
            <ConfirmDialog
              title={`Approve ${count}?`}
              action="Approve all"
              trigger={<Button icon={<Checkmark20Regular />}>Approve all</Button>}
              onConfirm={() => decide(review.ready, "approved")}
            >
              {review.open.length > review.ready.length
                ? "Stories that need attention stay open."
                : "You can still undo this before you submit."}
            </ConfirmDialog>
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
        {groups.map(({ id, label, changes }) => (
          <Section key={id} title={label}>
            <CardGrid minWidth={run.unit === "screenshot" && id !== "done" ? WIDE_CARD : cardSizes[id].width}>
              {changes.map((change) => (
                <ChangeCard
                  key={change.id}
                  change={change}
                  group={id}
                  review={review}
                  isSelecting={selectedIds.length > 0}
                  selection={
                    review.isLive && id !== "done" && id !== "known"
                      ? {
                          isSelected: selectedIds.includes(change.id),
                          onSelect: (isSelected) =>
                            setSelectedIds((ids) =>
                              isSelected ? [...ids, change.id] : ids.filter((other) => other !== change.id)
                            )
                        }
                      : null
                  }
                  onOpen={() => openChange(change)}
                />
              ))}
            </CardGrid>
          </Section>
        ))}
      </div>
      {selected.length > 0 && (
        <SelectionBar
          changes={selected}
          unit={run.unit}
          canApprove={selected.every((change) => !review.findBlock(change))}
          onDecide={(verdict) => decide(selected, verdict)}
          onClear={() => setSelectedIds([])}
          onMarkFlaky={async () => {
            if (await review.markFlaky(selected, true)) {
              setSelectedIds([])
              notify({
                title: "Marked as flaky",
                body: "They won’t block pull requests.",
                onUndo: () => void review.markFlaky(selected, false)
              })
            }
          }}
        />
      )}
    </>
  )
}
