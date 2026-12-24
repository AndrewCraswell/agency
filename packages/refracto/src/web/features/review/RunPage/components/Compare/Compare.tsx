import { useNavigate } from "@tanstack/react-router"
import { parseAsString, useQueryState } from "nuqs"
import { useState } from "react"
import type { Change, RunDetails } from "../../../../../../review/model.ts"
import { CompareLayout } from "../../../../../shared/components/CompareLayout/CompareLayout.tsx"
import { useDetailsPanel } from "../../../../../shared/components/CompareLayout/useDetailsPanel.ts"
import { linkToConversation } from "../../../../../shared/components/Conversation/Conversation.utils.ts"
import { Stage } from "../../../../../shared/components/Stage/Stage.tsx"
import { StoryMenu } from "../../../../../shared/components/StoryMenu/StoryMenu.tsx"
import { ViewSwitch } from "../../../../../shared/components/ViewSwitch/ViewSwitch.tsx"
import { useSetting } from "../../../../../shared/hooks/useSetting.ts"
import type { CompareView } from "../../../../../shared/state/preferences.ts"
import { leadShot, type Block } from "../../../../../shared/state/review.ts"
import { useCommentsPanel } from "../../../useCommentsPanel.ts"
import { useReview } from "../../../useReview.ts"
import { CommentsPanel } from "../Comments/CommentsPanel.tsx"
import { DecidedDrawer } from "../DecidedDrawer/DecidedDrawer.tsx"
import { ReviewProgress } from "../ReviewProgress.tsx"
import { RunHeader } from "../RunHeader.tsx"
import { SubmitReview } from "../SubmitReview/SubmitReview.tsx"
import { ChangeList } from "./ChangeList.tsx"
import { DecisionBar } from "./DecisionBar.tsx"
import { Inspector } from "./Inspector/Inspector.tsx"
import { ModeMenu } from "./ModeMenu.tsx"
import { NextPictures } from "./NextPictures.tsx"
import { useCompareActions } from "./useCompareActions.ts"
import { useCompareKeys } from "./useCompareKeys.ts"
import { useEvidence } from "./useEvidence.ts"
import { useShotNotes } from "./useShotNotes.tsx"

export interface CompareProps {
  run: RunDetails
  change: Change
}

/** One change up close, with what changed and what to do about it. */
export function Compare({ run, change }: CompareProps) {
  const navigate = useNavigate()
  const review = useReview(run)
  const comments = useCommentsPanel()
  const panel = useDetailsPanel(comments)
  const [preferredView] = useSetting("compareView")
  const [outlinesChanges, setOutlinesChanges] = useSetting("outlinesChanges")
  const [mode, setMode] = useQueryState("mode", parseAsString)
  const [view, setView] = useState<CompareView>(preferredView)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null)

  const shot = change.shots.find(({ id }) => id === mode) ?? leadShot(change)
  const block = review.findBlock(change)
  const isBroken = brokenUrl !== null && [shot?.after?.url, shot?.before?.url].includes(brokenUrl)
  const { tab, setTab, activeIssueId, setActiveIssueId, marks, singleLabel } = useEvidence(change, shot, block)
  const notes = useShotNotes({ run, change, shot, panel: comments })
  const actions = useCompareActions({
    run,
    change,
    review,
    comments,
    isBroken,
    onFinished: () => setIsSubmitting(true)
  })

  function chooseView(next: CompareView) {
    setView(next)
    setTab("visual")
  }

  function handleShowBlock(tabOrComments: Block["tab"]) {
    if (tabOrComments === "comments") {
      const conversation = review.holding.find(({ place }) => place?.changeId === change.id)

      if (conversation) {
        void navigate(linkToConversation(run.id, conversation, comments.isOpen))
      }

      return
    }

    void setMode(null)
    setTab(tabOrComments)
    panel.open()
  }

  useCompareKeys({ run, shot, actions, onView: chooseView, onToggleDetails: panel.toggle })

  return (
    <>
      <RunHeader
        run={run}
        page="compare"
        changeId={change.id}
        actions={<SubmitReview run={run} review={review} isOpen={isSubmitting} onOpenChange={setIsSubmitting} />}
      />
      <ReviewProgress run={run} />
      <CompareLayout
        title={change.title}
        subtitle={run.unit === "screenshot" && shot?.example ? `in ${shot.example}` : change.subtitle}
        panel={panel}
        side={
          comments.isOpen && (
            <CommentsPanel
              run={run}
              changeId={change.id}
              shotId={shot?.id}
              onMove={({ id }) => notes.startMoving?.(id)}
            />
          )
        }
        list={<ChangeList run={run} review={review} current={change} onOpen={actions.open} />}
        details={
          shot && (
            <Inspector
              run={run}
              change={change}
              shot={shot}
              review={review}
              tab={tab}
              activeIssueId={activeIssueId}
              onTab={setTab}
              onActiveIssue={setActiveIssueId}
              onShot={({ id }) => setMode(id)}
              onOpenChange={actions.open}
            />
          )
        }
        choice={
          (!panel.isOpen || comments.isOpen) &&
          shot &&
          change.shots.length > 1 && <ModeMenu shots={change.shots} current={shot} onShot={({ id }) => setMode(id)} />
        }
        views={
          shot?.before &&
          shot.after && <ViewSwitch view={singleLabel === undefined ? view : null} onChange={chooseView} />
        }
        menu={
          shot && (
            <StoryMenu
              hasShortcuts
              story={shot}
              runId={run.id}
              isFlaky={change.flaky !== null}
              onToggleFlaky={actions.canBeFlaky ? actions.toggleFlaky : undefined}
            />
          )
        }
      >
        <Stage
          pictures={{
            after: shot?.after ?? null,
            before: shot?.before ?? null,
            isBeforeMissing: shot?.isBeforeMissing,
            areas: shot?.isChanged ? shot.areas : []
          }}
          label={`${change.title} ${change.subtitle}`}
          view={view}
          outlinesChanges={outlinesChanges}
          marks={marks}
          singleLabel={singleLabel}
          comments={notes.comments}
          onOutlineChanges={setOutlinesChanges}
          onIgnoreArea={notes.onIgnoreArea}
          onPictureError={setBrokenUrl}
        >
          <DecisionBar
            run={run}
            change={change}
            review={review}
            isRoomy={panel.isRoomy}
            showsSteps={panel.isRoomy || panel.isSmall}
            isBroken={isBroken}
            onMove={actions.move}
            onDecide={actions.decide}
            onToggleFlaky={actions.toggleFlaky}
            onShowBlock={handleShowBlock}
          />
        </Stage>
      </CompareLayout>
      <DecidedDrawer run={run} review={review} />
      <NextPictures review={review} change={change} />
    </>
  )
}
