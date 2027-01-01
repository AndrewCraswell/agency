import { readFile } from "node:fs/promises"
import path from "node:path"
import { sumBy } from "es-toolkit"
import { findCiProvider } from "../adapters/ciProviders.ts"
import type { GithubApiOptions } from "../adapters/github/api.ts"
import { githubPullRequests } from "../adapters/github/pullRequests.ts"
import { readGithubRun, watchGithubRun, type GithubRun } from "../adapters/github/run.ts"
import {
  describeCapturing,
  describeEnd,
  describeReview,
  describeStopped,
  type CommentSubject
} from "../adapters/reviewComment.ts"
import type { PullRequests, ReviewComment, ReviewStatus } from "../contracts/pullRequests.ts"
import type { RunSummary } from "../contracts/reporter.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { gatherSummary } from "../engine/gate.ts"
import { isForkBranch } from "../forkBranch.ts"
import { findProjectId, runAddress, storybookAddress } from "../reviewAddress.ts"
import { gather, headOf } from "../slicedRun.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { dashboardPublisher } from "./dashboardPublisher.ts"
import { DATA_DIR, STORYBOOK_DIR } from "./dataDir.ts"
import { downloadArtifact, nameInArtifacts } from "./downloadArtifact.ts"
import { saveJoinedRun } from "./merge.ts"
import { deleteParts, hasAllParts, openParts, partsDirectory } from "./partFiles.ts"
import type { ReportProgress } from "./progress.ts"
import { reportRun } from "./reportRun.ts"

/**
 * A review still sends all changes of a run to the browser at once, and anyone's pull request can send one. This is enough
 * for about 1,250 stories.
 */
const MOST_CHARACTERS = 1_000_000

export interface FollowOptions {
  config: ResolvedConfig
  run: GithubRun
  github: GithubApiOptions & { pollMs?: number }
  /** Where the run says how it is going. */
  pullRequests: PullRequests
  /** The project's name in the artifacts, which comes from its folder. */
  artifactId: string
  dashboardUrl: string
  /** The page with the log of this workflow. */
  logUrl: string
  download?: typeof downloadArtifact
  report: ReportProgress
}

type Stage =
  | { name: "capturing" }
  | { name: "finished"; summary: RunSummary }
  | { name: "stopped"; reason: string; logUrl: string }

/**
 * Follows the run that GitHub started this workflow for, with the settings that GitHub puts in the environment. Returns the
 * ID of the run.
 */
export async function follow(report: ReportProgress): Promise<string> {
  const read = (name: string) => {
    const value = process.env[name]

    if (!value) {
      throw new Error(
        `\`refracto ci follow\` needs ${name}. It runs in a GitHub workflow that starts on \`workflow_run\`.`
      )
    }

    return value
  }

  const repository = read("GITHUB_REPOSITORY")
  const token = read("GITHUB_TOKEN")
  const folder = path.relative(read("GITHUB_WORKSPACE"), process.cwd()).replaceAll(path.sep, "/")
  const dashboardUrl = read("REFRACTO_ADDRESS").replace(/\/$/, "")

  const github = { repository, readToken: async () => token, apiUrl: process.env.GITHUB_API_URL }

  const place = {
    run: readGithubRun(JSON.parse(await readFile(read("GITHUB_EVENT_PATH"), "utf8"))),
    github,
    pullRequests: githubPullRequests({ ...github, folder: findProjectId(dashboardUrl) === null ? undefined : folder }),
    logUrl: `${read("GITHUB_SERVER_URL")}/${repository}/actions/runs/${read("GITHUB_RUN_ID")}`
  }

  await followRun({
    ...place,
    // Storage access belongs to the dashboard. Use only the trusted checkout for project settings.
    config: await loadConfig(process.cwd())
      .then(dashboardPublisher(dashboardUrl, folder, place.run.id))
      .catch(<Failure>(error: Failure) => failOnPullRequest(error, "this run", place)),
    artifactId: nameInArtifacts(folder),
    dashboardUrl,
    report
  })

  return place.run.id
}

/**
 * Saves a run for the dashboard while another workflow captures it, and links to it from its pull request: first to the
 * Storybook, as soon as that is built, and then to the review.
 *
 * This process has secrets, and the other workflow may have run anyone's code. So nothing from there runs here. Its files
 * are only data, and GitHub says which change they belong to.
 */
export async function followRun(options: FollowOptions): Promise<void> {
  const { config, run, github, pullRequests, artifactId, dashboardUrl, logUrl, report } = options
  const { download = downloadArtifact } = options
  const { records, storybooks } = config
  const { id, branch, commit, title, author, startedAt, workflowRun } = run
  let stage: Stage = { name: "capturing" }
  /** The first thing that went wrong. The workflow fails with it, so that someone can start it again. */
  const asFailure = <Cause>(cause: Cause) => (cause instanceof Error ? cause : new Error(String(cause), { cause }))
  let failure: Error | null = null
  let storageFailure: Error | null = null
  let lastComment: Promise<void> = Promise.resolve()

  const failOnStorage = <Failure>(error: Failure) =>
    failOnPullRequest(error, stage.name === "finished" ? "everything" : "this run", options)

  // After a failure, someone can start this again. It then does what is missing, and keeps a saved run with its reviews.
  const [saved, hadStorybook] = await Promise.all([records.openRun(id), storybooks?.has(id)]).catch(failOnStorage)
  let hasStorybook = hadStorybook ?? false
  const watcher = watchGithubRun(run, github)
  const storybookArtifact = `refracto-storybook-${artifactId}`
  const store = storybooks?.takesForks === true || !isForkBranch(branch) ? storybooks : undefined

  const started = {
    id,
    project: config.project,
    branch,
    commit,
    title,
    author,
    // The number only helps to find the run, so it's saved without one when nobody answers.
    pullRequest: saved ? (headOf(saved).pullRequest ?? null) : await pullRequests.find(run).catch(() => null),
    startedAt,
    isUploadingStorybook: store !== undefined && !hasStorybook,
    hasStopped: false
  }

  if (saved) {
    stage = await finish(saved)
  }

  const fetchArtifact = (name: string, folder: string) =>
    download({ repository: github.repository, workflowRun, name, folder })

  const show = (status: ReviewStatus) => pullRequests.showStatus(commit, status)

  /** Writes how things stand now. One comment waits for the other, so that an old one never replaces a newer one. */
  function comment(): Promise<void> {
    const next = lastComment
      .catch(() => undefined)
      .then(() => {
        const subject = { id, branch, commit, dashboardUrl, hasStorybook }

        return pullRequests.comment(run, describeStage(stage, subject), {
          isOnlyUpdate: stage.name === "stopped" || (stage.name === "finished" && stage.summary.passed && !hasStorybook)
        })
      })

    lastComment = next

    return next
  }

  async function showStage(): Promise<void> {
    await Promise.all([
      show({ name: "Refracto dashboard", ...describeStatus(stage, runAddress(dashboardUrl, id)) }),
      // Until the Storybook can be opened, a comment has nothing to offer.
      stage.name === "capturing" ? null : comment()
    ])
  }

  /** Tells the dashboard how far this run is. The results matter more, so they are still saved when this fails. */
  async function updateStarted(): Promise<void> {
    try {
      await records.started?.save(started)
    } catch (error) {
      storageFailure ??= asFailure(error)
    }
  }

  async function uploadStorybook(target: NonNullable<typeof store>): Promise<void | "superseded"> {
    try {
      await fetchArtifact(storybookArtifact, STORYBOOK_DIR)
      const result = await target.save(id, STORYBOOK_DIR, started.pullRequest?.number)

      if (result === "superseded") {
        return result
      }

      hasStorybook = true
      report({ type: "storybookReady" })
    } catch (error) {
      // The pictures can still be reviewed.
      failure = asFailure(error)
    } finally {
      started.isUploadingStorybook = false
      await updateStarted()
    }
  }

  async function publishStorybook(target: NonNullable<typeof store>): Promise<void> {
    if (!hasStorybook && (await uploadStorybook(target)) === "superseded") {
      return
    }

    await show({
      name: "Refracto Storybook",
      state: hasStorybook ? "success" : "error",
      description: hasStorybook ? "Ready" : "The upload failed. Open the log to see why.",
      url: hasStorybook ? storybookAddress(dashboardUrl, id) : logUrl
    })

    if (hasStorybook) {
      await comment()
    }
  }

  /** Gets the results as soon as they are there. The other workflow still has work after that. */
  async function fetchResults(): Promise<boolean> {
    const fetchParts = () => fetchArtifact(`refracto-part-*-of-${artifactId}`, partsDirectory(DATA_DIR))

    // The first machine makes this one, so without it there are no complete results.
    if (!(await watcher.waitForArtifact(`refracto-part-0-of-${artifactId}`))) {
      return false
    }

    await fetchParts()

    if (!(await hasAllParts(DATA_DIR))) {
      await watcher.waitForEnd()
      await fetchParts()
    }

    return true
  }

  async function saveResults(): Promise<Stage> {
    const parts = await openParts(DATA_DIR)
    const size = sumBy(parts, ({ characters }) => characters)

    if (size > MOST_CHARACTERS) {
      throw new Error(
        `These results are too large for the dashboard. They have ${size.toLocaleString("en")} characters. The most is ${MOST_CHARACTERS.toLocaleString("en")}, which is enough for about 1,250 stories.`
      )
    }

    const origin = { id, branch, commit, pullRequest: started.pullRequest }
    const joined = await saveJoinedRun(config, parts, origin, report)
    // GitHub shows the report on the page of this job.
    const { summary } = await reportRun(joined, config.reporters, findCiProvider())
    await deleteParts(DATA_DIR)

    return { name: "finished", summary }
  }

  if (!saved && !(await watcher.waitForArtifact(storybookArtifact))) {
    // Either nothing that the stories load has changed, or the Storybook couldn't be built. The pull request already says
    // which, and only a comment about an earlier commit has to change.
    const subject = { id, branch, commit, dashboardUrl, hasStorybook }
    const content = (await watcher.waitForEnd()) ? describeEnd(subject, null) : describeStopped(subject, run.url)
    await pullRequests.comment(run, content, { isOnlyUpdate: true })
    report({ type: "nothingToSave" })

    // Someone started it from the dashboard, which has waited for it since.
    if (await records.started?.load(id)) {
      await records.started?.save({ ...started, isUploadingStorybook: false, hasStopped: true }).catch(failOnStorage)
    }

    return
  }

  await records.started?.save(started).catch(failOnStorage)

  const [uploading, announcing] = [store && publishStorybook(store), saved ? null : showStage()].map((task) =>
    task?.catch(<Failure>(error: Failure) => {
      failure ??= asFailure(error)
    })
  )

  try {
    if (!saved) {
      stage = (await fetchResults())
        ? await saveResults()
        : { name: "stopped", reason: "This run didn’t finish", logUrl: run.url }
    }
  } catch (error) {
    // The reason can quote the results, which anyone can write. So it stays in the log, and the pull request links there.
    stage = { name: "stopped", reason: "Refracto couldn’t save this run. Open the log to see why.", logUrl }
    failure = asFailure(error)
  }

  await announcing
  await showStage().catch(<Failure>(error: Failure) => {
    failure ??= asFailure(error)
  })
  await uploading

  if (stage.name === "stopped") {
    started.hasStopped = true
    await updateStarted()
  }

  if (storageFailure) {
    await failOnStorage(failure ?? storageFailure)
  }

  if (failure) {
    throw failure
  }
}

/** Says on the pull request that `what` couldn't be saved. The reason stays in the log, where "Details" leads. */
async function failOnPullRequest<Failure>(
  error: Failure,
  what: "everything" | "this run",
  { run, pullRequests, logUrl }: Pick<FollowOptions, "logUrl" | "pullRequests" | "run">
): Promise<never> {
  const description = `Refracto couldn’t save ${what}. Open the log to see why.`
  const status: ReviewStatus = { name: "Refracto dashboard", state: "error", description, url: logUrl }

  // GitHub may not answer either, and the first reason matters more.
  await pullRequests.showStatus(run.commit, status).catch(() => undefined)
  throw error
}

const finish = async (run: SlicedRun): Promise<Stage> => ({
  name: "finished",
  summary: await gather(run, gatherSummary())
})

function describeStage(stage: Stage, subject: CommentSubject): ReviewComment {
  if (stage.name === "capturing") {
    return describeCapturing(subject)
  }

  if (stage.name === "stopped") {
    return describeStopped(subject, stage.logUrl)
  }

  return stage.summary.passed ? describeEnd(subject, stage.summary) : describeReview(subject, stage.summary)
}

function describeStatus(stage: Stage, address: string): Omit<ReviewStatus, "name"> {
  if (stage.name === "capturing") {
    return { state: "pending", description: "Taking pictures", url: address }
  }

  if (stage.name === "stopped") {
    return { state: "error", description: stage.reason, url: stage.logUrl }
  }

  return stage.summary.passed
    ? { state: "success", description: "Nothing to review", url: address }
    : { state: "pending", description: "Waiting for a review", url: address }
}
