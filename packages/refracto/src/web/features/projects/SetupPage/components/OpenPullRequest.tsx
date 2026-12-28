import { Button, Link, Spinner } from "@fluentui/react-components"
import { BranchRequest20Regular, Link20Regular, Open20Regular } from "@fluentui/react-icons"
import { useClipboard } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import type { ProjectSetup } from "../../../../../review/model.ts"
import type { WorkflowLine } from "../../../../../review/writeWorkflow.ts"
import { describeError } from "../../../../shared/api/describeError.ts"
import { useOpenSetupPullRequestMutation } from "../../../../shared/api/reviewApi.ts"
import { connectUrl } from "../../../../shared/api/signInApi.ts"
import { InlineMessage, type InlineMessageProps } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { captureOn, isComplete, workflowEditorUrl } from "../SetupPage.utils.ts"
import { useSetupChoice } from "../useSetupChoice.ts"
import { useOpenPullRequestStyles } from "./OpenPullRequest.styles.ts"

export interface OpenPullRequestProps {
  setup: ProjectSetup
  lines: WorkflowLine[]
  /** What someone pastes on GitHub, when Refracto can't add it. */
  text: string
}

const SERVER_ERROR = 500

const OPEN = { todo: "Open pull request", now: "Opening pull request" }
const UPDATE = { todo: "Update pull request", now: "Updating pull request" }

/** Adds the workflow in a pull request, or says who stands in the way and what helps then. */
export function OpenPullRequest({ setup, lines, text }: OpenPullRequestProps) {
  const classes = useOpenPullRequestStyles()
  const clipboard = useClipboard()
  const navigate = useNavigate()
  const notify = useNotify()
  const choice = useSetupChoice()
  const [openPullRequest, { data: result, error, isLoading }] = useOpenSetupPullRequestMutation()
  const { id, repository, pullRequest, canPush } = setup
  const isDisabled = !isComplete(choice)
  const words = pullRequest ? UPDATE : OPEN

  function follow() {
    void navigate({ to: "/projects/setup/$projectId/first-run", params: { projectId: id }, search: true })
  }

  async function handleOpen() {
    const { data: answer } = await openPullRequest({ id, captureOn: captureOn(choice) })

    if (answer?.kind === "opened") {
      follow()
    }
  }

  function handleCopy(link: string) {
    clipboard.copy(link)
    notify({ title: "Link copied", intent: "success" })
  }

  /** GitHub opens in its own tab. Here, the page starts to wait for the pull request. */
  function handleEditor() {
    clipboard.copy(text)
    follow()
  }

  const editorButton = (
    <Button
      as="a"
      appearance="primary"
      icon={<Open20Regular />}
      href={workflowEditorUrl(setup, lines)}
      target="_blank"
      rel="noreferrer"
      disabled={isDisabled}
      onClick={handleEditor}
    >
      {setup.workflowFile === null ? "Add on GitHub" : "Edit on GitHub"}
    </Button>
  )

  if (!canPush) {
    return (
      <Obstacle
        intent="info"
        message={`On GitHub, you can look at ${repository} but not push to it.`}
        button={
          <Button appearance="primary" icon={<Link20Regular />} onClick={() => handleCopy(globalThis.location.href)}>
            Copy link to this page
          </Button>
        }
      />
    )
  }

  if (error) {
    const { status = 0, message, reason } = describeError(error)
    const isDisconnected = reason === "connectionExpired" || reason === "notConnected"

    return (
      <Obstacle
        intent="error"
        message={status >= SERVER_ERROR ? "GitHub isn’t answering. Try again in a minute." : message}
        button={
          isDisconnected ? (
            <Button as="a" appearance="primary" href={connectUrl(location.pathname)}>
              Connect GitHub
            </Button>
          ) : (
            <Button appearance="primary" disabled={isDisabled} onClick={handleOpen}>
              Try again
            </Button>
          )
        }
      />
    )
  }

  if (result?.kind === "notAllowed") {
    const { settingsUrl } = result

    return (
      <Obstacle
        intent="warning"
        message={`A GitHub admin of ${repository.split("/")[0]} has to allow this first.`}
        action={settingsUrl ? { label: "Copy link for an admin", onClick: () => handleCopy(settingsUrl) } : undefined}
        button={editorButton}
      />
    )
  }

  if (result?.kind === "branchRefused") {
    return (
      <Obstacle intent="warning" message={`${repository} doesn’t let Refracto add a branch.`} button={editorButton} />
    )
  }

  return (
    <div className={classes.actions}>
      <Button
        appearance="primary"
        icon={isLoading ? <Spinner size="tiny" aria-hidden /> : <BranchRequest20Regular />}
        disabled={isDisabled}
        disabledFocusable={isLoading}
        onClick={handleOpen}
      >
        {isLoading ? words.now : words.todo}
      </Button>
      {pullRequest && (
        <Link href={pullRequest.url} target="_blank" rel="noreferrer">
          {pullRequest.title} #{pullRequest.number}
        </Link>
      )}
    </div>
  )
}

interface ObstacleProps extends Pick<InlineMessageProps, "action" | "intent"> {
  message: string
  button: ReactNode
}

function Obstacle({ message, button, ...bar }: ObstacleProps) {
  const classes = useOpenPullRequestStyles()

  return (
    <div className={classes.column}>
      <div className={classes.message}>
        <InlineMessage {...bar}>{message}</InlineMessage>
      </div>
      {button}
    </div>
  )
}
