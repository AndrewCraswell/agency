import { parseAsString, useQueryState } from "nuqs"
import { useState } from "react"
import type { Change, RunDetails, Shot } from "../../../../../../review/model.ts"
import { CompareLayout } from "../../../../../shared/components/CompareLayout/CompareLayout.tsx"
import { useDetailsPanel } from "../../../../../shared/components/CompareLayout/useDetailsPanel.ts"
import { Stage } from "../../../../../shared/components/Stage/Stage.tsx"
import { StoryMenu } from "../../../../../shared/components/StoryMenu/StoryMenu.tsx"
import { ViewSwitch } from "../../../../../shared/components/ViewSwitch/ViewSwitch.tsx"
import { useSetting } from "../../../../../shared/hooks/useSetting.ts"
import type { CompareView } from "../../../../../shared/state/preferences.ts"
import { useCommentsPanel } from "../../../useCommentsPanel.ts"
import { useReview } from "../../../useReview.ts"
import { CommentsPanel } from "../Comments/CommentsPanel.tsx"
import { DecidedDrawer } from "../DecidedDrawer/DecidedDrawer.tsx"
import { RunHeader } from "../RunHeader.tsx"
import { RunMessages } from "../RunMessages.tsx"
import { SubmitReview } from "../SubmitReview/SubmitReview.tsx"
import { ChangeList } from "./ChangeList.tsx"
import { DecisionBar } from "./DecisionBar.tsx"
import { Inspector } from "./Inspector/Inspector.tsx"
import { ModeMenu } from "./ModeMenu.tsx"
import { ModeTag } from "./ModeTag.tsx"
import { NextPictures } from "./NextPictures.tsx"
import { TestFailureCard } from "./TestFailureCard/TestFailureCard.tsx"
import { useCompareActions } from "./useCompareActions.ts"
import { useCompareKeys } from "./useCompareKeys.ts"
import { useEvidence } from "./useEvidence.ts"
import { useSelection } from "./useSelection.ts"
import { useShotNotes } from "./useShotNotes.tsx"

export interface CompareProps {
  run: RunDetails
  change: Change
  shot: Shot
}

/** One screenshot up close, with what changed and what to do about it. */
export function Compare({ run, change, shot }: CompareProps) {
  const current = { change, shot }
  const review = useReview(run)
  const selection = useSelection(run, review)
  const comments = useCommentsPanel()
  const panel = useDetailsPanel(comments)
  const [preferredView] = useSetting("opensIn")
  const [outlinesChanges, setOutlinesChanges] = useSetting("outlinesChanges")
  const [, setMode] = useQueryState("mode", parseAsString)
  const [view, setView] = useState<CompareView>(preferredView)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null)

  const evidence = useEvidence(current, review.findBlock(current), review.newIssuesIn(current))
  const { marks, singleLabel, failedTest, setTab } = evidence
  // An issue or a failure can be in an ignored element too, so a single picture shows everything.
  const { after, before } = singleLabel === undefined ? (shot.compared ?? shot) : shot
  const isBroken = brokenUrl !== null && [after?.url, before?.url].includes(brokenUrl)
  const notes = useShotNotes({ run, change, shot, panel: comments })
  const actions = useCompareActions({
    run,
    current,
    review,
    comments,
    isBroken,
    onFinished: () => setIsSubmitting(true)
  })

  const openMode = ({ id }: Shot) => void setMode(id)
  const verdictOf = (other: Shot) => review.verdictOfShot({ change, shot: other })

  function chooseView(next: CompareView) {
    setView(next)
    setTab("visual")
  }

  useCompareKeys({ run, shot, actions, onView: chooseView, onToggleDetails: panel.toggle })

  return (
    <>
      <RunHeader
        isInReview
        run={run}
        actions={<SubmitReview run={run} review={review} isOpen={isSubmitting} onOpenChange={setIsSubmitting} />}
      />
      <RunMessages run={run} />
      <CompareLayout
        title={change.title}
        subtitle={change.size !== null && shot.example ? `in ${shot.example}` : change.subtitle}
        panel={panel}
        side={
          comments.isOpen && (
            <CommentsPanel run={run} changeId={change.id} shotId={shot.id} onMove={({ id }) => notes.startMoving(id)} />
          )
        }
        list={<ChangeList run={run} review={review} current={change} selection={selection} actions={actions} />}
        details={
          <Inspector
            run={run}
            current={current}
            review={review}
            evidence={evidence}
            onShot={openMode}
            onIgnoreIssue={actions.ignoreIssue}
          />
        }
        choice={
          (!panel.isOpen || comments.isOpen) && change.shots.length > 1 ? (
            <ModeMenu shots={change.shots} current={shot} verdictOf={verdictOf} onShot={openMode} />
          ) : (
            change.size === null && <ModeTag shots={change.shots} current={shot} />
          )
        }
        views={before && after && <ViewSwitch view={singleLabel === undefined ? view : null} onChange={chooseView} />}
        menu={<StoryMenu hasShortcuts story={shot} runId={run.id} />}
      >
        <Stage
          pictures={{ after, before, isBeforeMissing: shot.isBeforeMissing, areas: shot.isChanged ? shot.areas : [] }}
          label={`${change.title} ${change.subtitle}`}
          view={view}
          outlinesChanges={outlinesChanges}
          marks={marks}
          singleLabel={singleLabel}
          note={failedTest && { label: "Why the test failed", content: <TestFailureCard {...failedTest} /> }}
          comments={notes.comments}
          onOutlineChanges={setOutlinesChanges}
          onPictureError={setBrokenUrl}
        >
          <DecisionBar
            current={current}
            review={review}
            isRoomy={panel.isRoomy}
            isBroken={isBroken}
            showsFlaky={actions.showsFlaky}
            flakyProblem={actions.flakyProblem}
            onMove={actions.move}
            onDecide={actions.decide}
            onToggleFlaky={actions.toggleFlaky}
          />
        </Stage>
      </CompareLayout>
      <DecidedDrawer run={run} review={review} />
      <NextPictures review={review} current={current} />
    </>
  )
}
