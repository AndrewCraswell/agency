import { Body1, Button, mergeClasses, ProgressBar, SearchBox, Title2 } from "@fluentui/react-components"
import { Link20Regular } from "@fluentui/react-icons"
import { sortBy } from "es-toolkit"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { useState } from "react"
import { plural } from "../../../../../plural.ts"
import type { ReviewAccess, RunDetails } from "../../../../../review/model.ts"
import { sizeOf } from "../../../../../review/verdicts.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useCopyLink } from "../../../../shared/hooks/useCopyLink.ts"
import { usePageLink, type PageAddress } from "../../../../shared/hooks/usePageLink.ts"
import { groupByComponent } from "../../changeGroups.ts"
import { ReviewObstacleDialog } from "../../RunPage/components/SubmitReview/ReviewObstacleDialog.tsx"
import { useSendReview } from "../../RunPage/components/SubmitReview/useSendReview.ts"
import { useReview } from "../../useReview.ts"
import {
  approveFirst,
  countIssues,
  describeBroken,
  hasFailed,
  haveAllNotLoaded,
  listStartingIssues,
  sortScreenshots
} from "../FirstPicturesPage.utils.ts"
import { AccessMessage } from "./AccessMessage.tsx"
import { ApproveFirst, type FirstChoices } from "./ApproveFirst.tsx"
import { BrokenStories } from "./BrokenStories.tsx"
import { useFirstPicturesStyles } from "./FirstPictures.styles.ts"
import { PictureGrid } from "./PictureGrid.tsx"
import { PicturesMenu } from "./PicturesMenu.tsx"

export interface FirstPicturesProps {
  run: RunDetails
  /** Undefined when nobody can tell. Approving then says what is missing. */
  access: ReviewAccess | undefined
}

const VIEWS = ["broken"] as const

export function FirstPictures({ run, access }: FirstPicturesProps) {
  const classes = useFirstPicturesStyles()
  const copyLink = useCopyLink()
  const review = useReview(run)
  const [firstToReview] = review.ordered

  const reviewAddress: PageAddress = firstToReview
    ? { to: "/runs/$runId/$changeId", params: { runId: run.id, changeId: firstToReview.id } }
    : { to: "/runs/$runId", params: { runId: run.id } }

  const reviewLink = usePageLink(reviewAddress)
  const [choices, setChoices] = useState<FirstChoices>({ acceptsFailures: true, ignoresIssues: true })
  const [filter, setFilter] = useState("")
  const [view, setView] = useQueryState("show", parseAsStringLiteral(VIEWS).withOptions({ history: "push" }))

  const { ready, withIssues, broken } = sortScreenshots(run, review)
  const issues = listStartingIssues(withIssues, review)
  const failed = broken.filter(hasFailed)
  const approved = choices.ignoresIssues ? [...ready, ...withIssues] : ready
  const acceptsFailures = choices.acceptsFailures && failed.length > 0
  const isComplete = acceptsFailures ? failed.length === broken.length : broken.length === 0

  const decided = {
    ...review,
    toSubmission: () => ({
      ...approveFirst(review.toSubmission(), approved, choices.ignoresIssues ? issues : new Map()),
      ...(acceptsFailures && { acceptsFailures })
    })
  }

  const sending = useSendReview(run, decided, {
    title: "First pictures approved",
    ...(access?.repository && { to: "/runs/last-steps" }),
    ...(!(isComplete && approved.length === ready.length + withIssues.length) && {
      body: "What still needs a fix waits in this run."
    })
  })

  const { isSending, obstacle, problem } = sending
  const canReview = !access?.refusal
  // Someone turned a picture down, or a comment waits. That takes the usual review.
  const isUnderReview = review.counts.rejected > 0 || review.holding.length > 0
  const components = sortBy([...groupByComponent(run.changes)], [({ title }) => title.toLowerCase()])
  const shown = components.filter(({ title }) => title.toLowerCase().includes(filter.trim().toLowerCase()))

  if (view === "broken" && broken.length > 0) {
    return (
      <div className={classes.page}>
        <BrokenStories run={run} broken={broken} onBack={() => void setView(null)} />
      </div>
    )
  }

  return (
    <div className={mergeClasses(classes.page, isSending && classes.still)}>
      {access && <AccessMessage access={access} />}
      {problem && !obstacle && !isSending && (
        <InlineMessage intent="error" action={{ label: "Try again", onClick: () => void sending.send() }}>
          Nothing was approved. {problem.message}
        </InlineMessage>
      )}
      <div className={classes.top}>
        {isSending ? (
          <div className={classes.saving}>
            <Title2 as="h2" id="saving" className={classes.title}>
              {access?.repository ? "Saving in the pull request" : "Saving"}
            </Title2>
            <ProgressBar aria-labelledby="saving" thickness="large" />
          </div>
        ) : (
          <>
            <div className={classes.words}>
              <Title2 as="h2" className={classes.title}>
                First pictures
              </Title2>
              <Body1 className={classes.scope}>
                {plural(components.length, "component")}, {plural(run.changes.length, "story", "stories")}
              </Body1>
            </div>
            <div className={classes.actions}>
              <SearchBox
                placeholder="Find a component"
                aria-label="Find a component"
                value={filter}
                className={classes.search}
                onChange={(_, { value }) => setFilter(value)}
              />
              {!canReview && (
                <Button icon={<Link20Regular />} onClick={() => void copyLink()}>
                  Copy link
                </Button>
              )}
              {canReview && isUnderReview && (
                <Button as="a" {...reviewLink} appearance="primary">
                  Continue review
                </Button>
              )}
              {canReview && !isUnderReview && (
                <ApproveFirst
                  pictureCount={sizeOf(approved)}
                  failed={{ count: failed.length, haveNotLoaded: haveAllNotLoaded(failed) }}
                  issueCount={countIssues(issues)}
                  isForPullRequests={access?.repository !== null}
                  choices={choices}
                  onChange={setChoices}
                  onConfirm={() => void sending.send()}
                />
              )}
              <PicturesMenu runId={run.id} reviewAddress={reviewAddress} />
            </div>
          </>
        )}
      </div>
      {broken.length > 0 && !isSending && (
        <InlineMessage intent="warning" action={{ label: "Show them", onClick: () => void setView("broken") }}>
          {describeBroken(broken)}
        </InlineMessage>
      )}
      <div inert={isSending} className={mergeClasses(isSending && classes.resting)}>
        <PictureGrid run={run} components={shown} onShowAll={() => setFilter("")} />
      </div>
      {obstacle && <ReviewObstacleDialog run={run} review={decided} sending={sending} obstacle={obstacle} />}
    </div>
  )
}
