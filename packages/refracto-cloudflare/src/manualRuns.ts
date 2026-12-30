import type { RunStore } from "@better-apps/refracto/contracts/recordStore"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RepositoryList } from "@better-apps/refracto/contracts/repositoryList"
import type { Author } from "@better-apps/refracto/contracts/runRecord"
import type { StartedRunStore } from "@better-apps/refracto/contracts/startedRun"
import type {
  NewRun,
  RunAgainResult as WorkflowAgainResult,
  WorkflowRuns
} from "@better-apps/refracto/contracts/workflowRuns"
import type { Person, RunAgainResult, StartRunResult } from "@better-apps/refracto/review/model"
import { NotStartedError } from "@better-apps/refracto/review/notStartedError"
import type { ReviewSource } from "@better-apps/refracto/review/source"
import { WORKFLOW_PATH } from "@better-apps/refracto/review/workflowPath"
import { allowManualStart, hasManualStart } from "@better-apps/refracto/review/writeWorkflow"
import { ownAccount, type Task } from "./ownAccount.ts"
import type { ProjectAccess } from "./projectAccess.ts"
import { findSettingsUrl } from "./repositorySettings.ts"
import type { Reviewer } from "./signIn.ts"

/** The addresses that start runs. */
const STARTS = /^\/api\/(?:branches\/pull-request|runs|runs\/[^/]+\/again)$/

/** All projects of a repository share its workflow, so they share this branch, too. */
const PROPOSAL_BRANCH = "refracto-start-runs"

export const STARTING: Task = {
  purpose: "to start runs",
  viewer: "You can look at this project, but not start its runs."
}

export interface ManualRunsPlace {
  /** The project's name. */
  project: string
  repository: string
  host: Pick<RepositoryHost, "address" | "name" | "proposals" | "repositories" | "workflowRuns">
  access: Pick<ProjectAccess, "canReview">
  runs: Pick<RunStore, "openRun"> & { started: StartedRunStore }
  /** Says what this person may learn about someone who wrote a commit. */
  describeAuthor(this: void, author: Author): Promise<Person>
}

/** The repository, with what the person's own account may do there. */
interface OpenRepository {
  workflows: WorkflowRuns
  repositories: RepositoryList
  token: string
}

type ManualRuns = Pick<ReviewSource, "findBranches" | "openStartPullRequest" | "runAgain" | "startRun">

/** Whether a request starts something, so that a refusal can say what the person wanted to do. */
export const startsRuns = ({ method, url }: Request): boolean => method === "POST" && STARTS.test(new URL(url).pathname)

/** Starts runs with the person's own account, so it takes the same permission as a push. */
export function manualRuns(place: ManualRunsPlace, reviewer: Reviewer): ManualRuns {
  const { project, repository, host, runs, describeAuthor } = place
  const account = ownAccount(place, reviewer, STARTING)

  async function open(): Promise<OpenRepository> {
    const token = await account.needPush()

    return { workflows: host.workflowRuns(token, repository), repositories: host.repositories(token), token }
  }

  /** Shows the run from now on. CI saves it again under the same ID, once it has something to show. */
  async function show({ id, branch, commit, title, author, startedAt }: NewRun): Promise<RunAgainResult> {
    const run = { id, project, branch, commit, title, author, startedAt }
    await runs.started.save({ ...run, isUploadingStorybook: true, hasStopped: false })

    return { kind: "started", runId: id }
  }

  async function finish(result: WorkflowAgainResult, repositories: RepositoryList): Promise<RunAgainResult> {
    switch (result.kind) {
      case "started":
        return show(result.run)
      case "notAllowed":
        return { kind: "notAllowed", settingsUrl: await account.ask(findSettingsUrl(repositories, repository)) }
      case "refused":
        throw new NotStartedError(result.message)
    }
  }

  /** The service looks at the workflow on the chosen branch. The one on the main branch says what would help. */
  async function explainMissingTrigger({ repositories, token }: OpenRepository): Promise<StartRunResult> {
    const [{ mainBranch }, [workflow = null], pullRequest] = await Promise.all([
      repositories.findPlace(repository),
      repositories.openFiles(repository).read([WORKFLOW_PATH]),
      host.proposals(token, repository).find(PROPOSAL_BRANCH)
    ])

    return workflow && hasManualStart(workflow)
      ? { kind: "outdatedBranch", mainBranch }
      : { kind: "needsTrigger", pullRequest }
  }

  return {
    async findBranches(text) {
      const { workflows } = await open()
      const branches = await account.ask(workflows.findBranches(text.trim()))

      return Promise.all(
        branches.map(async (branch) => ({ ...branch, author: branch.author && (await describeAuthor(branch.author)) }))
      )
    },
    async startRun(branch) {
      const opened = await open()
      const result = await account.ask(opened.workflows.start(WORKFLOW_PATH, branch))

      return result.kind === "noTrigger"
        ? account.ask(explainMissingTrigger(opened))
        : finish(result, opened.repositories)
    },
    async openStartPullRequest() {
      const { repositories, token } = await open()

      const result = await account.ask(
        repositories.findPlace(repository).then(({ mainBranch }) =>
          host.proposals(token, repository).open({
            branch: PROPOSAL_BRANCH,
            mainBranch,
            path: WORKFLOW_PATH,
            write(existing) {
              if (existing === null) {
                throw new Error(`${repository} has no ${WORKFLOW_PATH}.`)
              }

              return allowManualStart(existing)
            },
            title: "Let people start Refracto by hand",
            description: "Refracto can then take pictures of any branch, also of one without a pull request."
          })
        )
      )

      switch (result.kind) {
        case "opened":
          return result
        case "branchRefused":
          return { kind: "branchRefused" }
        case "notAllowed":
          return { kind: "notAllowed", settingsUrl: await account.ask(findSettingsUrl(repositories, repository)) }
      }
    },
    async runAgain(runId) {
      const { workflows, repositories } = await open()
      const known = (await runs.openRun(runId)) ?? (await runs.started.load(runId))

      if (!known) {
        throw new NotStartedError("This run isn’t here anymore.")
      }

      return finish(await account.ask(workflows.startAgain(runId)), repositories)
    }
  }
}
