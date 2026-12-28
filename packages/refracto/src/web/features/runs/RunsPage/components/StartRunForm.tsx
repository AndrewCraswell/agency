import {
  Button,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  Spinner,
  type MessageBarIntent
} from "@fluentui/react-components"
import type { ReactNode } from "react"
import type { RunSummary } from "../../../../../review/model.ts"
import { describeError } from "../../../../shared/api/describeError.ts"
import {
  useGetReviewAccessQuery,
  useOpenStartPullRequestMutation,
  useStartRunMutation
} from "../../../../shared/api/reviewApi.ts"
import { connectUrl } from "../../../../shared/api/signInApi.ts"
import { InlineMessage } from "../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { BranchField } from "./BranchField.tsx"
import { NewestCommit } from "./NewestCommit.tsx"
import { OpenRunButton } from "./OpenRunButton.tsx"
import { useStartRunDialogStyles } from "./StartRunDialog.styles.ts"
import { useBranchSearch } from "./useBranchSearch.ts"

export interface StartRunFormProps {
  runs: readonly RunSummary[]
  onStarted: () => void
}

/** What stands in the way of the run, and the button that helps. */
interface Obstacle {
  intent: MessageBarIntent
  message: string
  button?: ReactNode
}

const SERVER_ERROR = 500

export function StartRunForm({ runs, onStarted }: StartRunFormProps) {
  const classes = useStartRunDialogStyles()
  const notify = useNotify()
  const search = useBranchSearch()
  const [startRun, starting] = useStartRunMutation()
  const [openPullRequest, opening] = useOpenStartPullRequestMutation()
  const { data: access } = useGetReviewAccessQuery()
  const { branch } = search
  const repository = access?.repository?.name ?? "The repository"
  const isBusy = starting.isLoading || opening.isLoading

  async function handleStart() {
    const { data: result } = await startRun({ branch: branch?.name ?? "" })

    if (result?.kind === "started") {
      onStarted()
    }
  }

  /** The answers are about the branch that was chosen before. */
  function handleChoose(name: string | undefined) {
    search.choose(name)
    starting.reset()
    opening.reset()
  }

  async function handleCopy(link: string) {
    await navigator.clipboard.writeText(link)
    notify({ title: "Link copied" })
  }

  const primary = (text: string, onClick: () => void) => (
    <Button appearance="primary" className={classes.button} onClick={onClick}>
      {text}
    </Button>
  )

  const allowFirst = (settingsUrl: string | null): Obstacle => ({
    intent: "warning",
    message: `A GitHub admin of ${repository.split("/")[0]} has to allow this first.`,
    button: settingsUrl === null ? undefined : primary("Copy link for an admin", () => void handleCopy(settingsUrl))
  })

  const waitForMerge = (url: string): Obstacle => ({
    intent: "info",
    message: "You can start runs once the pull request is merged.",
    button: (
      <Button as="a" appearance="primary" className={classes.button} href={url} target="_blank" rel="noreferrer">
        View pull request
      </Button>
    )
  })

  function describeFailure<Failure>(error: Failure, onRetry: () => void): Obstacle {
    const { status = SERVER_ERROR, message, reason, isNotImplemented } = describeError(error)

    if (isNotImplemented || reason === "cannotPush" || reason === "viewer") {
      return { intent: "info", message }
    }

    if (reason) {
      const button = (
        <Button as="a" appearance="primary" className={classes.button} href={connectUrl(location.pathname)}>
          Connect GitHub
        </Button>
      )

      return { intent: "info", message, button }
    }

    return {
      intent: "error",
      message: status >= SERVER_ERROR ? "GitHub isn’t answering. Try again in a minute." : message,
      button: primary("Try again", onRetry)
    }
  }

  function findPullRequestObstacle(): Obstacle | null {
    if (opening.error) {
      return describeFailure(opening.error, () => void openPullRequest())
    }

    switch (opening.data?.kind) {
      case "opened":
        return waitForMerge(opening.data.pullRequest.url)
      case "notAllowed":
        return allowFirst(opening.data.settingsUrl)
      case "branchRefused":
        return { intent: "warning", message: `${repository} doesn’t let Refracto add a branch.` }
      case undefined:
        return null
    }
  }

  function findStartObstacle(): Obstacle | null {
    if (starting.error) {
      return describeFailure(starting.error, () => void handleStart())
    }

    switch (starting.data?.kind) {
      case "notAllowed":
        return allowFirst(starting.data.settingsUrl)
      case "needsTrigger":
        return starting.data.pullRequest
          ? waitForMerge(starting.data.pullRequest.url)
          : {
              intent: "info",
              message: "Refracto’s workflow can’t be started by hand yet.",
              button: primary("Open pull request", () => void openPullRequest())
            }
      case "outdatedBranch":
        return {
          intent: "info",
          message: `This branch has an older workflow. Merge ${starting.data.mainBranch} into it first.`,
          button: primary("Try again", () => void handleStart())
        }
      case "started":
      case undefined:
        return null
    }
  }

  function findObstacle(): Obstacle | null {
    if (search.problem) {
      return describeFailure(search.problem, search.retryAll)
    }

    const going = runs.find((run) => run.branch === branch?.name && run.outcome === "capturing")

    if (going && !starting.isLoading) {
      return {
        intent: "info",
        message: "This branch has a run going already.",
        button: <OpenRunButton runId={going.id} />
      }
    }

    return findPullRequestObstacle() ?? findStartObstacle()
  }

  const obstacle = findObstacle()

  return (
    <DialogBody>
      <DialogTitle>Start a run</DialogTitle>
      <DialogContent className={classes.content}>
        {!search.problem && <BranchField search={{ ...search, choose: handleChoose }} isDisabled={isBusy} />}
        {obstacle ? (
          <InlineMessage intent={obstacle.intent}>{obstacle.message}</InlineMessage>
        ) : (
          <NewestCommit branch={branch} />
        )}
      </DialogContent>
      <DialogActions>
        <DialogTrigger disableButtonEnhancement>
          <Button className={classes.button}>Cancel</Button>
        </DialogTrigger>
        {isBusy && (
          <Button
            appearance="primary"
            className={classes.button}
            icon={<Spinner size="tiny" aria-hidden />}
            disabledFocusable
          >
            {opening.isLoading ? "Opening pull request" : "Starting run"}
          </Button>
        )}
        {!isBusy && obstacle?.button}
        {!isBusy && !obstacle && (
          <Button appearance="primary" className={classes.button} disabledFocusable={!branch} onClick={handleStart}>
            Start run
          </Button>
        )}
      </DialogActions>
    </DialogBody>
  )
}
