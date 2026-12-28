import type { RunStore } from "@better-apps/refracto/contracts/recordStore"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RepositoryList } from "@better-apps/refracto/contracts/repositoryList"
import type { StartedRunStore } from "@better-apps/refracto/contracts/startedRun"
import type {
  NewRun,
  RunAgainResult as WorkflowAgainResult,
  WorkflowRuns
} from "@better-apps/refracto/contracts/workflowRuns"
import { describePerson } from "@better-apps/refracto/review/local/describeRun"
import type { RunAgainResult, StartRunResult } from "@better-apps/refracto/review/model"
import { NotStartedError } from "@better-apps/refracto/review/notStartedError"
import { ReviewRefusedError } from "@better-apps/refracto/review/reviewRefused"
import type { ReviewSource } from "@better-apps/refracto/review/source"
import { WORKFLOW_PATH } from "@better-apps/refracto/review/workflowPath"
import { allowManualStart, hasManualStart } from "@better-apps/refracto/review/writeWorkflow"
import { attempted } from "./attempted.ts"
import { isRefusal, needToken, notAnswering, type ProjectAccess, type Refusal } from "./projectAccess.ts"
import { findSettingsUrl } from "./repositorySettings.ts"
import type { Reviewer } from "./signIn.ts"

/** The addresses that start runs. */
const STARTS = /^\/api\/(?:branches\/pull-request|runs|runs\/[^/]+\/again)$/

/** All projects of a repository share its workflow, so they share this branch, too. */
const PROPOSAL_BRANCH = "refracto-start-runs"

const PURPOSE = "to start runs"

export interface ManualRunsPlace {
  /** The project's name. */
  project: string
  repository: string
  host: Pick<RepositoryHost, "address" | "name" | "proposals" | "repositories" | "workflowRuns">
  access: Pick<ProjectAccess, "canReview">
  runs: Pick<RunStore, "loadRun"> & { started: StartedRunStore }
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

/** Says it for someone who wants to start a run. Otherwise, it's about reviews. */
export function refuseStart(refusal: Refusal, { host, repository }: Pick<ManualRunsPlace, "host" | "repository">) {
  const messages = {
    cannotPush: `On ${host.name}, you can look at ${repository} but not push to it.`,
    connectionExpired: refusal.message,
    notConnected: `Connect your ${host.name} account ${PURPOSE}.`,
    viewer: "You can look at this project, but not start its runs."
  }

  return refusal.reason ? { ...refusal, message: messages[refusal.reason] } : refusal
}

/** Starts runs with the person's own account, so it takes the same permission as a push. */
export function manualRuns(place: ManualRunsPlace, reviewer: Reviewer): ManualRuns {
  const { project, repository, host, access, runs } = place

  function fail(refusal: Refusal): never {
    const { reason, message } = refuseStart(refusal, place)

    throw reason ? new ReviewRefusedError(reason, message) : new Error(message)
  }

  async function open(): Promise<OpenRepository> {
    const permission = await access.canReview(reviewer)

    if (!permission.isGranted) {
      return fail(permission)
    }

    const found = await needToken(reviewer, host, PURPOSE)

    if (isRefusal(found)) {
      return fail(found)
    }

    const { token } = found

    return { workflows: host.workflowRuns(token, repository), repositories: host.repositories(token), token }
  }

  /** People can't do anything with the reason why the service failed, so it stays in the log. */
  async function askHost<Answer>(question: Promise<Answer>): Promise<Answer> {
    const answer = await attempted(question)

    if (answer instanceof Error) {
      console.error("The repository isn't answering about its runs.", answer)

      throw new Error(notAnswering(host.name))
    }

    return answer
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
        return { kind: "notAllowed", settingsUrl: await askHost(findSettingsUrl(repositories, repository)) }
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
      const branches = await askHost(workflows.findBranches(text.trim()))

      return branches.map((branch) => ({ ...branch, author: branch.author && describePerson(branch.author) }))
    },
    async startRun(branch) {
      const opened = await open()
      const result = await askHost(opened.workflows.start(WORKFLOW_PATH, branch))

      return result.kind === "noTrigger" ? askHost(explainMissingTrigger(opened)) : finish(result, opened.repositories)
    },
    async openStartPullRequest() {
      const { repositories, token } = await open()

      const result = await askHost(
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
          return { kind: "notAllowed", settingsUrl: await askHost(findSettingsUrl(repositories, repository)) }
      }
    },
    async runAgain(runId) {
      const { workflows, repositories } = await open()
      const known = (await runs.loadRun(runId)) ?? (await runs.started.load(runId))

      if (!known) {
        throw new NotStartedError("This run isn’t here anymore.")
      }

      return finish(await askHost(workflows.startAgain(runId)), repositories)
    }
  }
}
