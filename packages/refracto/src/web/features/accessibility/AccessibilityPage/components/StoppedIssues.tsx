import { Button, Card, mergeClasses, Subtitle1 } from "@fluentui/react-components"
import { AccessibilityCheckmark48Regular } from "@fluentui/react-icons"
import { useId } from "react"
import type { AccessibilityOverview } from "../../../../../review/model.ts"
import { useCoverLinkStyles } from "../../../../shared/components/CoverLink/CoverLink.styles.ts"
import { PictureSheet } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { Rings } from "../../../../shared/components/Rings/Rings.tsx"
import { findCardFrame, moveInto } from "../../../../shared/frame.ts"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { EMPTY_DRAFT, useDrafts } from "../../../../shared/state/drafts.ts"
import { PLAIN_TINT, tintOf } from "../../../../shared/surfaces.ts"
import { useSideCardStyles } from "./SideCard.styles.ts"
import { useStoppedIssuesStyles } from "./StoppedIssues.styles.ts"

export interface StoppedIssuesProps {
  stopped: AccessibilityOverview["stopped"]
}

const PICTURE = { width: 300, height: 90, maxScale: 1.3 }

/** New issues that a review holds back, so the list on this page only gets shorter. */
export function StoppedIssues({ stopped }: StoppedIssuesProps) {
  const side = useSideCardStyles()
  const classes = useStoppedIssuesStyles()
  const cover = useCoverLinkStyles()
  const titleId = useId()
  const { runId = "", changeId = "" } = stopped ?? {}
  const link = usePageLink({ to: "/runs/$runId/$changeId", params: { runId, changeId } })
  const draft = useDrafts(({ drafts }) => drafts[runId] ?? EMPTY_DRAFT)
  const ignoredCount = Object.values(draft.acceptedIssues).flatMap((reasons) => Object.keys(reasons)).length
  const count = Math.max(0, (stopped?.count ?? 0) - ignoredCount)

  if (!stopped || count === 0) {
    return (
      <Card aria-label="New issues" className={side.card}>
        <div aria-hidden className={mergeClasses(classes.desk, classes.empty)} style={{ background: PLAIN_TINT }}>
          <AccessibilityCheckmark48Regular />
        </div>
        <div className={side.words}>
          <Subtitle1 as="h3" className={side.title}>
            No new issues
          </Subtitle1>
          <Quiet>New ones stop in review.</Quiet>
        </div>
      </Card>
    )
  }

  const { runTitle, picture, boxes, kind } = stopped
  const frame = findCardFrame([picture], boxes)
  const scale = Math.min(PICTURE.maxScale, PICTURE.width / frame[2], PICTURE.height / frame[3])

  return (
    <Card focusMode="off" aria-label="New issues" className={mergeClasses(cover.card, side.card)}>
      <div aria-hidden className={classes.desk} style={{ background: tintOf(kind) }}>
        <span className={classes.picture}>
          <PictureSheet picture={picture} frame={frame} {...PICTURE} />
          <Rings rings={boxes.map((box) => ({ box: moveInto(frame, box), label: null }))} scale={scale} tone="bad" />
        </span>
      </div>
      <div className={side.words}>
        <Subtitle1 as="h3" id={titleId} className={side.title}>
          {count} stopped in review
        </Subtitle1>
        <Quiet isTruncated>{runTitle}</Quiet>
        <span className={side.space} />
        <Button as="a" {...link} aria-describedby={titleId} className={mergeClasses(classes.action, cover.button)}>
          Review
        </Button>
      </div>
    </Card>
  )
}
