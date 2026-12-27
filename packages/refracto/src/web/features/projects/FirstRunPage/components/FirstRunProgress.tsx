import { Body1, Button, Divider, ProgressBar, Title3 } from "@fluentui/react-components"
import { Open20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { formatNumber } from "../../../../shared/format.ts"
import { workflowEditorUrl } from "../../SetupPage/SetupPage.utils.ts"
import { useFirstRunPageStyles } from "../FirstRunPage.styles.ts"
import { useFirstRunProgressStyles } from "./FirstRunProgress.styles.ts"
import { FirstRunSteps } from "./FirstRunSteps.tsx"
import type { FollowFirstRunProps } from "./FollowFirstRun.tsx"

const TITLES = {
  pullRequest: "Waiting for GitHub",
  storybook: "Building Storybook",
  stories: "Finding stories",
  pictures: "Taking pictures"
}

/** How far the first run is, and what someone can do in the meantime. */
export function FirstRunProgress({ setup, run, lines, isOld }: FollowFirstRunProps) {
  const pageClasses = useFirstRunPageStyles()
  const classes = useFirstRunProgressStyles()
  const navigate = useNavigate()
  const { step, problem, progress, pullRequest, storybookUrl } = run
  const isWaiting = step === "pullRequest"
  const isTakingPictures = !problem && step === "pictures"

  return (
    <div className={pageClasses.column}>
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- An `output` can't contain headings. */}
      <div role="status" className={classes.heading}>
        <Title3 as="h2" className={classes.title}>
          {describeTitle()}
        </Title3>
        {isWaiting && <Body1>This page moves on as soon as your pull request is open.</Body1>}
        {problem && <Body1>Push a fix to the pull request. This page moves on by itself.</Body1>}
      </div>
      {isTakingPictures && (
        <div className={classes.progress}>
          <ProgressBar
            value={progress?.done}
            max={progress?.total}
            thickness="large"
            aria-label="Stories with a picture"
          />
          {progress && (
            <Body1>
              {formatNumber(progress.done)} of {formatNumber(progress.total)} stories
              {progress.secondsLeft !== null && !isOld && `, about ${progress.secondsLeft} seconds left`}
            </Body1>
          )}
        </div>
      )}
      <FirstRunSteps run={run} />
      {(!problem || pullRequest) && <Divider />}
      {!problem && (
        <Quiet>
          You can close this page.{" "}
          {isWaiting ? "Your project keeps its place under Projects." : "The run goes on without you."}
        </Quiet>
      )}
      <div className={classes.actions}>
        {isWaiting && (
          <>
            <Button
              as="a"
              icon={<Open20Regular />}
              href={workflowEditorUrl(setup, lines)}
              target="_blank"
              rel="noreferrer"
            >
              Open GitHub again
            </Button>
            <Button
              appearance="subtle"
              onClick={() =>
                navigate({
                  to: "/projects/setup/$projectId",
                  params: { projectId: setup.id },
                  search: (current) => ({ ...current, file: "open" })
                })
              }
            >
              Back to the file
            </Button>
          </>
        )}
        {problem && pullRequest && (
          <Button as="a" icon={<Open20Regular />} href={pullRequest.url} target="_blank" rel="noreferrer">
            Open pull request
          </Button>
        )}
        {!problem && storybookUrl && (
          <Button as="a" icon={<StorybookLogo />} href={storybookUrl} target="_blank" rel="noreferrer">
            Open Storybook
          </Button>
        )}
      </div>
    </div>
  )

  function describeTitle(): string {
    if (problem) {
      return problem.kind === "storybookFailed" ? "Storybook didn’t build" : "This run didn’t finish"
    }

    return TITLES[step ?? "pictures"]
  }
}
