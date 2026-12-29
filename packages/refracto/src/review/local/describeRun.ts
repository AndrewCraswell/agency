import { capitalize, orderBy, uniq, uniqBy } from "es-toolkit"
import type { CaptureEnvironment } from "../../contracts/baselines.ts"
import type { Author, RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import { describeEnvironmentChange } from "../../engine/environmentChange.ts"
import { isFirstRun } from "../../engine/firstRun.ts"
import { hasNewFailure } from "../../engine/gate.ts"
import { isOnMain } from "../../engine/mainBranch.ts"
import { describeUnreachableHosts } from "../../engine/unreachableHosts.ts"
import type { Person, Reviewer, RunDetails, RunOutcome, RunSummary, Verdict } from "../model.ts"
import {
  describeChange,
  findComparison,
  findVerdict,
  isChange,
  listChangedStories,
  listStoriesSetAside
} from "./describeChanges.ts"
import { describeNotCaptured } from "./describeNotCaptured.ts"
import { describePassedRules } from "./describePassedRules.ts"
import { describeStory } from "./describeStory.ts"
import { findContent } from "./frameContent.ts"
import type { FindPicture } from "./pictures.ts"

const PREVIEW_SIZE = 4

/** One picture in a list is as wide as this many fit. */
const SAMPLE_SIZE = 3

/** Someone in a run whose address the one who is looking may not learn. Then it is empty, and no saved run has this. */
export interface HiddenAuthor extends Author {
  /** Tells them apart from everyone else. */
  hiddenAs: string
}

export function describePerson({ hiddenAs, name, email }: Author & Partial<HiddenAuthor>): Person {
  return { id: hiddenAs ?? (email || name), name, email: email || null }
}

/** Describes a run for a list. It reads only the pictures that a list shows. */
export async function summarizeForReview(run: RunRecord, me: Person, findPicture: FindPicture): Promise<RunSummary> {
  const verdicts = run.results.filter(isChange).map((result) => findVerdict(run, result))
  const count = (wanted: Verdict | null) => verdicts.filter((verdict) => verdict === wanted).length
  const outcome = findOutcome(run, verdicts)
  const preview = outcome === "unchanged" ? pickSamples(run) : pickPreview(run)

  return {
    id: run.id,
    title: titleOf(run),
    branch: run.branch,
    isOnMain: isOnMain(run),
    pullRequest: run.pullRequest ?? null,
    commit: describeCommit(run),
    author: run.author && describePerson(run.author),
    // Runs on this computer wait for the person who uses it, and for nobody else.
    reviewers: [describeReviewer(run, me, outcome)],
    neededApprovals: 1,
    outcome,
    startedAt: run.startedAt,
    tookMs: run.captureMs,
    browser: describeBrowser(run.environment),
    comparedWith: null,
    note: describeUnreachableHosts(run) ?? describeEnvironmentChange(run),
    counts: {
      changed: verdicts.length,
      approved: count("approved"),
      rejected: count("rejected"),
      open: count(null)
    },
    storyCount: listChangedStories(run).length,
    preview: await Promise.all(preview.map((results) => describeChange(run, results, findPicture)))
  }
}

/** Outside a git repository, there is neither an ID nor a message. */
export function describeCommit({ branch, commit, title }: Pick<RunRecord, "branch" | "commit" | "title">) {
  return { id: /^[\da-f]{7,}$/.test(commit) ? commit : null, title: title ?? `Run on ${branch}` }
}

/** Leaves out the parts of the version that say nothing to people. */
function describeBrowser({ browser, browserVersion }: CaptureEnvironment): string {
  return `${capitalize(browser)} ${browserVersion.split(".")[0]}`
}

export async function describeRun(
  run: RunRecord,
  me: Person,
  findPicture: FindPicture
): Promise<Omit<RunDetails, "replacedBy" | "storybook">> {
  const [summary, changes] = await Promise.all([
    summarizeForReview(run, me, findPicture),
    Promise.all(
      [...listChangedStories(run), ...listStoriesSetAside(run)].map((results) =>
        describeChange(run, results, findPicture)
      )
    )
  ])

  return {
    ...summary,
    changes,
    rules: describePassedRules(run),
    notCaptured: describeNotCaptured(run),
    progress: null,
    failure: null,
    canChangeReview: run.beforeReview !== undefined && !run.isClosed,
    isFirst: isFirstRun(run)
  }
}

function describeReviewer({ review }: RunRecord, me: Person, outcome: RunOutcome): Reviewer {
  return {
    person: {
      ...(review?.reviewer ? describePerson(review.reviewer) : me),
      job: null,
      group: null,
      owns: null,
      canOpenProject: true
    },
    state: outcome === "approved" || outcome === "rejected" ? outcome : "waiting",
    answeredAt: review?.submittedAt ?? null,
    isOptional: false,
    reason: null
  }
}

/**
 * Picks the stories that show best what a run changed: the ones without a decision, one for each component before a
 * second one of the same, and the largest change first. A story that failed isn't finished, so it comes last.
 */
function pickPreview(run: RunRecord): StoryResult[][] {
  const largestFirst = orderBy(listChangedStories(run), [measureChange], ["desc"])
  const seen = new Set<string>()

  const ranked = largestFirst.map((story) => {
    const { id } = describeStory(story[0]!)
    const isRepeat = seen.has(id)
    seen.add(id)

    return {
      story,
      isDecided: story.filter(isChange).every((result) => findVerdict(run, result) !== null),
      hasFailed: story.some(hasNewFailure),
      isRepeat
    }
  })

  return orderBy(ranked, ["isDecided", "hasFailed", "isRepeat"], ["asc", "asc", "asc"])
    .slice(0, PREVIEW_SIZE)
    .map(({ story }) => story)
}

/** Picks a few pictures of a run that changed none, from as many kinds of components as it can, and the largest first. */
function pickSamples({ results }: RunRecord): StoryResult[][] {
  const captured = results.filter(({ outcome }) => outcome.status === "captured")
  const largestFirst = orderBy(captured, [measureContent], ["desc"])
  const components = uniqBy(largestFirst, (result) => describeStory(result).id)
  const kinds = uniqBy(components, (result) => describeStory(result).kind)

  return uniq([...kinds, ...components])
    .slice(0, SAMPLE_SIZE)
    .map((result) => [result])
}

/** How many pixels changed in the mode that changed the most. In a new story, everything it draws counts. */
function measureChange(results: readonly StoryResult[]): number {
  return Math.max(
    ...results.map((result) => {
      const comparison = findComparison(result)

      if (comparison?.status === "same") {
        return 0
      }

      return comparison?.status === "different" ? comparison.differentPixels : measureContent(result)
    })
  )
}

function measureContent(result: StoryResult): number {
  const [, , width, height] = findContent(result) ?? [0, 0, 0, 0]

  return width * height
}

function findOutcome(run: RunRecord, verdicts: readonly (Verdict | null)[]): RunOutcome {
  const waiting = run.isClosed ? "closed" : "review"

  if (verdicts.length === 0) {
    return "unchanged"
  }

  if (verdicts.includes(null)) {
    return waiting
  }

  // Without a submitted review, someone can still change a decision made in the terminal.
  if (verdicts.includes("rejected")) {
    return run.review ? "rejected" : waiting
  }

  return "approved"
}

/** A pull request says what it is about. Its newest commit often only says what someone did last, such as a merge. */
export function titleOf({ pullRequest, title, branch }: Pick<RunRecord, "branch" | "pullRequest" | "title">): string {
  return pullRequest?.title ?? title ?? `Run on ${branch}`
}
