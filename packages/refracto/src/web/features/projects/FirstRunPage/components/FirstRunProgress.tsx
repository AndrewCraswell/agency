import { Body1, Button, Divider, ProgressBar, Title3 } from "@fluentui/react-components"
import { Open20Regular } from "@fluentui/react-icons"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { formatNumber } from "../../../../shared/format.ts"
import { workflowEditorUrl } from "../../SetupPage/SetupPage.utils.ts"
import { useFirstRunPageStyles } from "../FirstRunPage.styles.ts"
import { BackToFile } from "./BackToFile.tsx"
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
  const { step, problem, progress, pullRequest, storybookUrl } = run
  const isWaiting = step === "pullRequest"
  const isOpen = isWaiting && pullRequest !== null
  /** Until the server knows the pull request, the workflow is the only place to go on. */
  const opensEditor = !pullRequest && (isWaiting || problem !== null)
  const isTakingPictures = !problem && step === "pictures"

  return (
    <div className={pageClasses.column}>
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- An `output` can't contain headings. */}
      <div role="status" className={classes.heading}>
        <Title3 as="h2" className={classes.title}>
          {problem ? "Storybook didn’t build" : TITLES[step ?? "pictures"]}
        </Title3>
        {isWaiting && (
          <Body1>
            {isOpen
              ? "GitHub starts the first run in a moment."
              : "This page moves on as soon as your pull request is open."}
          </Body1>
        )}
        {problem && (
          <Body1>Push a fix to {pullRequest ? "the pull request" : "your branch"}. This page moves on by itself.</Body1>
        )}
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
      <Divider />
      {!problem && (
        <Quiet>
          You can close this page.{" "}
          {isWaiting ? "Your project keeps its place under Projects." : "The run goes on without you."}
        </Quiet>
      )}
      <div className={classes.actions}>
        {problem && pullRequest && (
          <Button as="a" icon={<Open20Regular />} href={pullRequest.url} target="_blank" rel="noreferrer">
            Open pull request
          </Button>
        )}
        {opensEditor && (
          <Button
            as="a"
            icon={<Open20Regular />}
            href={workflowEditorUrl(setup, lines)}
            target="_blank"
            rel="noreferrer"
          >
            Open GitHub again
          </Button>
        )}
        {isOpen && (
          <Button as="a" icon={<Open20Regular />} href={pullRequest.url} target="_blank" rel="noreferrer">
            View pull request
          </Button>
        )}
        {(opensEditor || isOpen) && <BackToFile projectId={setup.id} appearance="subtle" />}
        {!problem && storybookUrl && (
          <Button as="a" icon={<StorybookLogo />} href={storybookUrl} target="_blank" rel="noreferrer">
            Open Storybook
          </Button>
        )}
      </div>
    </div>
  )
}
