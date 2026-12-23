import { Body1, Button, FluentProvider, Title2, webDarkTheme, webLightTheme } from "@fluentui/react-components"
import { ArrowRight20Regular, BranchFork20Regular } from "@fluentui/react-icons"
import type { RunDetails } from "../../../../../review/model.ts"
import { sheetsOf } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { PictureSpread } from "../../../../shared/components/PictureSpread/PictureSpread.tsx"
import { PullRequestLink } from "../../../../shared/components/PullRequestLink/PullRequestLink.tsx"
import { useMyAnswer } from "../../../../shared/hooks/useMyAnswer.ts"
import { useOpenReview } from "../../../../shared/hooks/useOpenReview.ts"
import { useReviewInvitationStyles } from "./ReviewInvitation.styles.ts"

export interface ReviewInvitationProps {
  run: RunDetails
  /** The level that fits below the title of the message. */
  heading: "h2" | "h3"
}

const PLACES = [
  { left: "52%", top: "37%", width: 430, height: 224, rotation: 0 },
  { left: "20%", top: "17%", width: 290, height: 151, rotation: -6 },
  { left: "85%", top: "16%", width: 270, height: 140, rotation: 6 },
  { left: "14%", top: "56%", width: 230, height: 120, rotation: 5 },
  { left: "88%", top: "57%", width: 230, height: 120, rotation: -5 }
]

/** A run that waits for this person, led by its pictures. One press starts the review. */
export function ReviewInvitation({ run, heading }: ReviewInvitationProps) {
  const classes = useReviewInvitationStyles()
  const { counts, openRun, openNext } = useOpenReview(run)
  const isWaiting = useMyAnswer(run) === null && run.outcome === "review"
  const continueLabel = counts.decided > 0 ? "Continue review" : "Start review"

  return (
    <FluentProvider theme={webDarkTheme} className={classes.provider}>
      <section aria-label={run.title} className={classes.root}>
        <PictureSpread
          sheets={sheetsOf(run.changes)}
          places={PLACES}
          className={classes.pictures}
          sheetClassName={classes.sheet}
        />
        <div className={classes.words}>
          <Title2 as={heading} className={classes.title}>
            {run.title}
          </Title2>
          <span className={classes.source}>
            {run.pullRequest && (
              <Body1>
                <PullRequestLink isOnColor pullRequest={run.pullRequest} />
              </Body1>
            )}
            <span className={classes.branch}>
              <BranchFork20Regular />
              <Body1 wrap={false} truncate>
                {run.branch}
              </Body1>
            </span>
          </span>
          <FluentProvider theme={webLightTheme} className={classes.action}>
            <Button
              size="large"
              icon={<ArrowRight20Regular />}
              iconPosition="after"
              onClick={isWaiting ? openNext : openRun}
            >
              {isWaiting ? continueLabel : "Open the run"}
            </Button>
          </FluentProvider>
        </div>
      </section>
    </FluentProvider>
  )
}
