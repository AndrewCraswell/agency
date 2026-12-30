import { isEmptyObject, isEqual, omit, pick } from "es-toolkit"
import type { BaselineChange, BaselineEntry, BaselineManifest } from "../contracts/baselines.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type {
  Author,
  BeforeReview,
  Decision,
  IgnoreReasons,
  ImageComparison,
  RunRecord,
  RunReview,
  StoryDecisions,
  StoryResult
} from "../contracts/runRecord.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"
import { countViolations } from "./accessibility.ts"
import { canReview, hasFailedAccessibility, hasNewFailure } from "./gate.ts"
import { toRecordedFailure } from "./knownFailures.ts"
import { isOnMain } from "./mainBranch.ts"

/** What a run and git both say when no branch is checked out, or when the project isn't in a git repository. */
const UNKNOWN = "unknown"
const SHORT_COMMIT = 8

export type ReviewDecision =
  | { key: string; part: "image"; decision: Decision }
  | { key: string; part: "violations"; decision: "rejected" }
  /** Ignores the new violations. Nobody can do that without a reason, except for those that already have one. */
  | { key: string; part: "violations"; decision: "accepted"; reasons: IgnoreReasons }
  /** Records how the story fails now, or that it no longer does. */
  | { key: string; part: "failure"; decision: "accepted" }

/** An approved image, and what it ignores. The two are only ever approved together. */
type ApprovedPicture = Pick<BaselineEntry, "image" | "ignored">

/** The branch and commit that git has checked out. The baselines are files in it, so an approval lands there. */
export type Checkout = Pick<RunRecord, "branch" | "commit">

export interface FlakyMark {
  storyIds: readonly string[]
  isFlaky: boolean
}

interface ChangedRun {
  run: RunRecord
  /** What has to change in the baselines too. */
  changes: BaselineChange[]
}

/**
 * Records review decisions, and lists the baseline changes that follow from them. Everything that the run already has
 * counts as saved.
 */
export function applyDecisions(run: RunRecord, decisions: readonly ReviewDecision[]): ChangedRun {
  const changed = changeResults(run, decideResults(decisions))

  return { run: changed, changes: listChanges(run, changed, savedEntry) }
}

/** Changes each result by the decisions about it. A run can have thousands of both. */
function decideResults(decisions: readonly ReviewDecision[]): (result: StoryResult) => StoryResult {
  const byKey = Map.groupBy(decisions, ({ key }) => key)

  return (result) =>
    (byKey.get(result.key) ?? [])
      .filter(({ part }) => (part === "failure" ? canRecordFailure(result) : canReview(result, part)))
      .reduce(decidePart, result)
}

function changeResults(
  run: RunRecord,
  change: (result: StoryResult) => StoryResult,
  /** Whether everyone who had to approve did, so that all approvals count from now on. Without it, the run says that. */
  isAgreed?: boolean
): RunRecord {
  const changed = run.results.map(change)

  // Approvals that waited for a rejected story count from the moment that nothing is rejected any more.
  // Where several people answer, only they decide when that is.
  const endsWait =
    isAgreed ?? (!run.answers?.length && holdsBackApprovals(run) && !holdsBackApprovals({ ...run, results: changed }))

  return { ...run, results: endsWait ? changed.map((result) => setHeld(result, [])) : changed }
}

/** Lists what has to change in the baselines when a run changes. */
function listChanges(
  before: RunRecord,
  { results }: RunRecord,
  findEntry: (result: StoryResult) => BaselineEntry | null
): BaselineChange[] {
  return before.results.flatMap((result, index) => {
    const next = results[index]!

    if (next === result) {
      return []
    }

    const { from, to } = changeEntry(result, next, findEntry(result))

    return isEqual(from, to) ? [] : [{ key: result.key, from, to }]
  })
}

/** Marking a rejected picture as flaky also takes the rejection back, because the picture no longer needs a decision. */
function markFlaky(result: StoryResult, isFlaky: boolean): StoryResult {
  const { decisions, isFlaky: wasFlaky = false, outcome } = result

  if (outcome.status === "removed" || isFlaky === wasFlaky) {
    return result
  }

  const image = isFlaky && decisions.image === "rejected" ? null : decisions.image

  return { ...result, isFlaky, decisions: { ...decisions, image } }
}

/** Records one decision. An approval that a review held back for the same part no longer waits. */
function decidePart(result: StoryResult, choice: ReviewDecision): StoryResult {
  const { part, decision } = choice
  const stillHeld = result.heldApprovals?.filter((held) => held !== part) ?? []
  const decided = setHeld({ ...result, decisions: { ...result.decisions, [part]: decision } }, stillHeld)

  if (choice.part !== "violations") {
    return decided
  }

  return choice.decision === "accepted"
    ? { ...decided, ignoreReasons: { ...result.ignoreReasons, ...choice.reasons } }
    : omit(decided, ["ignoreReasons"])
}

export function setHeld(result: StoryResult, heldApprovals: NonNullable<StoryResult["heldApprovals"]>): StoryResult {
  if (heldApprovals.length > 0) {
    return { ...result, heldApprovals }
  }

  return result.heldApprovals ? omit(result, ["heldApprovals"]) : result
}

/** Leaves out the approvals that a review holds back, so that only what is in the baselines counts as approved. */
export function withoutHeldApprovals(result: StoryResult): StoryResult {
  const { decisions, heldApprovals = [] } = result
  const waiting = Object.fromEntries(heldApprovals.map((part) => [part, null]))

  return setHeld({ ...result, decisions: { ...decisions, ...waiting } }, [])
}

/** Updates the baselines and the saved run together. Returns the updated run. */
export async function saveDecisions(
  records: RecordStore,
  run: RunRecord,
  decisions: readonly ReviewDecision[],
  checkout: Checkout,
  /** Only for a project's first pictures. Before it has any baselines, the main branch can't say which failures are new. */
  earlyApproval?: RunReview
): Promise<RunRecord> {
  if (!earlyApproval && decisions.some(({ part }) => part === "failure")) {
    checkMainBranch(run)
  }

  checkBranch(run, checkout)

  // Someone else may have decided on other stories since this run was read.
  return records.updateRun(run.id, (latest) => {
    const current = earlyApproval
      ? { ...latest, earlyApprovals: [...(latest.earlyApprovals ?? []), earlyApproval] }
      : latest

    return updateApproved(records, current, (reviewed) => changeResults(reviewed, decideResults(decisions)))
  })
}

/**
 * Marks stories as flaky in every mode that has an approved image, here or in an earlier environment, or takes the mark
 * away. Updates the baselines and the saved run together, and returns the updated run.
 */
export async function saveFlakyMark(
  records: RecordStore,
  run: RunRecord,
  { storyIds, isFlaky }: FlakyMark,
  checkout: Checkout
): Promise<RunRecord> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, (latest) => applyFlakyMark(records, latest, { storyIds, isFlaky }))
}

/** Changes the mark in the baselines, and returns the run with it, which the caller still has to save. */
export async function applyFlakyMark(
  records: RecordStore,
  run: RunRecord,
  { storyIds, isFlaky }: FlakyMark,
  /** False while approvals wait for other people, whatever the mark changes. */
  isAgreed?: false
): Promise<RunRecord> {
  const wanted = new Set(storyIds)
  const results = run.results.filter(({ storyId }) => wanted.has(storyId))
  const marked = new Set(isFlaky ? await findApproved(records, run, results) : results)
  const markedIds = new Set(Array.from(marked, ({ storyId }) => storyId))
  const refused = isFlaky && storyIds.find((id) => !markedIds.has(id))

  if (refused) {
    throw new DecisionRefusedError(
      `The story ${refused} can’t be flaky. It has no approved picture yet, or it was removed.`
    )
  }

  return updateApproved(records, run, (current) =>
    changeResults(current, (result) => (marked.has(result) ? markFlaky(result, isFlaky) : result), isAgreed)
  )
}

/**
 * Finds the results with an approved image, here or in an earlier environment. Nobody has to look at a flaky story, so
 * without such an image one that never worked would pass.
 */
async function findApproved(
  records: RecordStore,
  run: RunRecord,
  results: readonly StoryResult[]
): Promise<StoryResult[]> {
  const keys = results.map(({ key }) => key)

  const [current, earlier] = await Promise.all([
    records.loadBaselines(run, keys),
    records.findPreviousBaselines(run, keys)
  ])

  const approved = [...(current ? [current] : []), ...earlier]

  return results.filter(
    ({ key, outcome }) => outcome.status !== "removed" && approved.some(({ entries }) => Boolean(entries[key]?.image))
  )
}

/**
 * Saves a review of the whole run. One rejected story sends the run back, so the baselines then stay as they are, and the
 * approvals are only saved with the run.
 */
export async function saveReview(
  records: RecordStore,
  run: RunRecord,
  decisions: readonly ReviewDecision[],
  review: RunReview,
  checkout: Checkout
): Promise<RunRecord> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    const saved = await reviewRun(records, latest, decisions, review)

    return {
      ...saved,
      beforeReview: rememberBefore(latest, saved, isSamePerson(latest.review?.reviewer, review.reviewer))
    }
  })
}

/** Decides for the whole run, and changes the baselines unless something is rejected. */
async function reviewRun(
  records: RecordStore,
  latest: RunRecord,
  decisions: readonly ReviewDecision[],
  review: RunReview
): Promise<RunRecord> {
  const current = await takeOutRejected(records, latest, decisions)
  const reviewed = { ...applyDecisions(current, decisions).run, review }

  return holdsBackApprovals(reviewed)
    ? holdNewApprovals(reviewed, current)
    : approveResults(records, { ...current, review }, decideResults(decisions))
}

/** The terminal puts an accepted story in the baselines straight away, so rejecting it now takes it out again. */
export async function takeOutRejected(
  records: RecordStore,
  run: RunRecord,
  decisions: readonly ReviewDecision[]
): Promise<RunRecord> {
  const byKey = new Map(run.results.map((result) => [result.key, result]))

  const takenBack = decisions.filter(
    ({ key, part, decision }) => decision === "rejected" && byKey.get(key)?.decisions[part] === "accepted"
  )

  return takenBack.length > 0
    ? updateApproved(records, run, (current) => changeResults(current, decideResults(takenBack)), { takesBack: true })
    : run
}

/** Saves the new approvals of a run without changing the baselines. */
const holdNewApprovals = (reviewed: RunRecord, before: RunRecord): RunRecord => ({
  ...reviewed,
  results: reviewed.results.map((result, index) => holdApprovals(result, before.results[index]!))
})

/**
 * Changes the results of a run, and puts every approval into the baselines, also those that waited. `change` gets each
 * result as the run has it now.
 */
export const approveResults = (
  records: RecordStore,
  run: RunRecord,
  change: (result: StoryResult) => StoryResult
): Promise<RunRecord> => updateApproved(records, run, (current) => changeResults(current, change, true))

/** One person can answer in several steps. All of them are one review, so only another person starts a new one. */
export function rememberBefore(before: RunRecord, { results }: RunRecord, isSameReview: boolean): BeforeReview {
  const known = isSameReview && before.beforeReview

  const changed = before.results.flatMap((result, index) => {
    const decisions = pickDecisions(result)

    return isEqual(decisions, pickDecisions(results[index]!)) ? [] : [[result.key, decisions] as const]
  })

  return {
    review: known ? known.review : before.review,
    results: { ...Object.fromEntries(changed), ...(known && known.results) }
  }
}

const pickDecisions = (result: StoryResult): StoryDecisions =>
  pick(result, ["decisions", "heldApprovals", "ignoreReasons"])

/** Git and the dashboard know people by their email address. Someone without a name in git reviews as nobody. */
const isSamePerson = (one: Author | null | undefined, other: Author | null | undefined): boolean =>
  (one?.email || one?.name) === (other?.email || other?.name)

/**
 * Brings the run and the baselines back to how they were before this person's review. Refuses when the branch or a baseline
 * has changed since, because that would bring back something old.
 */
export async function takeReviewBack(
  records: RecordStore,
  run: RunRecord,
  reviewer: Author | null,
  checkout: Checkout
): Promise<RunRecord> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    const { beforeReview, review } = latest

    if (!review || !beforeReview) {
      throw new DecisionRefusedError("This run has no review that you can take back.")
    }

    if (!isSamePerson(review.reviewer, reviewer)) {
      const name = review.reviewer?.name ?? "Someone else"

      throw new DecisionRefusedError(`${name} reviewed this run last, so only they can take that review back.`)
    }

    return restoreBefore(records, latest, beforeReview)
  })
}

/** Brings a run and the baselines back to how they were before the last review. */
export async function restoreBefore(
  records: RecordStore,
  latest: RunRecord,
  beforeReview: BeforeReview
): Promise<RunRecord> {
  const restored = await updateApproved(
    records,
    { ...latest, review: beforeReview.review },
    (current) => changeResults(current, (result) => restoreDecisions(result, beforeReview)),
    {
      takesBack: true,
      async check(restored, baselines, changes) {
        checkUnchanged(latest, restored, baselines)

        if (changes.length > 0) {
          await checkNewestCommit(records, latest)
        }
      }
    }
  )

  // The next run of the branch shows the same changes again, so it has to replace this one.
  return { ...omit(restored, ["beforeReview", "decisionCommits"]), ...pick(latest, ["decisionCommits"]) }
}

function restoreDecisions(result: StoryResult, { results }: BeforeReview): StoryResult {
  const before = results[result.key]

  return before ? { ...omit(result, ["decisions", "heldApprovals", "ignoreReasons"]), ...before } : result
}

/** Throws when the baselines no longer say what the review made of them, and not what they said before it either. */
function checkUnchanged(reviewed: RunRecord, restored: RunRecord, baselines: BaselineManifest["entries"]): void {
  const outdated = reviewed.results.find((result, index) => {
    const [after, before] = [result, restored.results[index]!].map(approvedEntry)
    const current = withoutMark(baselines[result.key] ?? null)

    return !isEqual(after, before) && !isEqual(current, after) && !isEqual(current, before)
  })

  if (outdated) {
    throw new DecisionRefusedError(
      `Someone changed what is approved for ${outdated.key} after your review, so you can’t take it back.`
    )
  }
}

/** Throws when someone else has committed to the branch since the last decision about this run. */
async function checkNewestCommit(records: RecordStore, run: RunRecord): Promise<void> {
  const newest = await records.findNewestCommit?.(run)

  if (newest !== undefined && newest !== run.decisionCommits?.at(-1)) {
    throw new DecisionRefusedError(
      `The branch ${run.branch} has changed since your review, so you can’t take it back. Review its next run instead.`
    )
  }
}

/** Marks what a review accepted without changing the baselines. What the terminal accepted before is already in them. */
function holdApprovals(result: StoryResult, before: StoryResult): StoryResult {
  const heldApprovals = (["image", "violations"] as const).filter(
    (part) =>
      result.decisions[part] === "accepted" &&
      (before.decisions[part] !== "accepted" || before.heldApprovals?.includes(part))
  )

  return setHeld(result, heldApprovals)
}

interface ApprovalOptions {
  takesBack?: boolean
  /** Throws if the change can't be saved. */
  check?: (
    changed: RunRecord,
    baselines: BaselineManifest["entries"],
    changes: readonly BaselineChange[]
  ) => Promise<void>
}

/**
 * Changes a run, and the baselines with it. Returns the run, which the caller still has to save. It only reads the baselines
 * of the results that change, because a large project has too many to read them all for each approval.
 */
async function updateApproved(
  records: RecordStore,
  run: RunRecord,
  change: (run: RunRecord) => RunRecord,
  { takesBack = false, check }: ApprovalOptions = {}
): Promise<RunRecord> {
  const { project, branch, commit, environment } = run
  const scope = { project, branch, commit, environment }
  const changed = change(run)
  const keys = run.results.flatMap((result, index) => (changed.results[index] === result ? [] : [result.key]))
  const entries = (keys.length > 0 && (await records.loadBaselines(scope, keys))?.entries) || {}
  const changes = listChanges(run, changed, ({ key }) => entries[key] ?? null)
  await check?.(changed, entries, changes)
  const saved = await records.updateBaselines(scope, changes, { takesBack })

  return saved === null ? changed : { ...changed, decisionCommits: [...(changed.decisionCommits ?? []), saved] }
}

/** Whether a submitted review rejected something, so that its approvals aren't in the baselines. */
export function holdsBackApprovals({ results, review }: RunRecord): boolean {
  return (
    review !== null &&
    results.some(
      (result) =>
        hasNewFailure(result) || hasFailedAccessibility(result) || Object.values(result.decisions).includes("rejected")
    )
  )
}

/**
 * Throws when approving a run would change the baselines of another branch. A run without a branch belongs to its commit,
 * so a new branch at that commit is fine too.
 */
export function checkBranch({ branch, commit }: Checkout, checkout: Checkout): void {
  if (branch === UNKNOWN) {
    if (commit !== checkout.commit) {
      const goBack = commit === UNKNOWN ? "Run" : `Switch to its commit, ${commit.slice(0, SHORT_COMMIT)}, or run`

      throw new Error(`This run has no branch. ${goBack} Refracto again on the branch you want to change.`)
    }
  } else if (branch !== checkout.branch) {
    const current = checkout.branch === UNKNOWN ? "no branch" : checkout.branch

    throw new Error(
      `This run is from the branch ${branch}, but ${current} is checked out. Switch to ${branch}, then try again.`
    )
  }
}

/** Throws unless the run is from the main branch. Any other branch could otherwise excuse its own new failure. */
function checkMainBranch(run: RunRecord): void {
  if (!isOnMain(run)) {
    const origin = run.branch === UNKNOWN ? "has no branch" : `is from the branch ${run.branch}`

    throw new Error(
      `Only failures on the main branch can be recorded, and this run ${origin}. Run Refracto on the main branch first.`
    )
  }
}

/** Whether a story fails now, or did when someone last recorded the failures. */
export function canRecordFailure({ baseline, outcome }: StoryResult): boolean {
  return outcome.status === "failed" || baseline?.failure !== undefined
}

/** How a new story compares with its approved image from another environment, or null if it never had one. */
export function findPreviousComparison({ outcome }: StoryResult): ImageComparison | null {
  return outcome.status === "captured" && outcome.visual.status === "new"
    ? (outcome.visual.previous?.comparison ?? null)
    : null
}

/**
 * Finds the entry that a decision replaces. That is what the run was compared with, or what its own decisions made of it.
 * For anything else, another run changed the baseline, and the store refuses the change.
 */
function findReplacedEntry(result: StoryResult, current: BaselineEntry | null): BaselineEntry | null {
  const { acceptedViolations, baseline } = result
  const approved = withoutMark(current)
  // Marking a story that has no baseline here yet writes down the violations that another environment accepted.
  const isOnlyMarked = isEqual(approved, withoutFailure({ image: null }, acceptedViolations)) && baseline === null
  const released = setHeld(result, [])
  const choices = [null, "accepted"] as const
  const recorded = [{}, { failure: "accepted" }] as const

  const isOwn = choices.some((image) =>
    choices.some((violations) =>
      recorded.some((failure) =>
        isEqual(approvedEntry({ ...released, decisions: { image, violations, ...failure } }), approved)
      )
    )
  )

  return isOwn || isOnlyMarked ? current : baseline
}

/** Works out which entry a change to a result replaces, and with what. `current` is what the baselines say now. */
function changeEntry(
  result: StoryResult,
  next: StoryResult,
  current: BaselineEntry | null
): Pick<BaselineChange, "from" | "to"> {
  const approved = approvedEntry(next)
  const isMarkChanged = Boolean(next.isFlaky) !== Boolean(result.isFlaky)

  // A mark approves nothing, so it leaves alone what another run has approved since.
  if (isMarkChanged && isEqual(approved, approvedEntry(result))) {
    return { from: current, to: setMark(withoutMark(current), next) }
  }

  const from = findReplacedEntry(result, current)
  const isDeleted = next.outcome.status === "removed" && approved === null
  // Someone may have marked the story in another run since, and an approval leaves that alone.
  const isFlaky = from && !isMarkChanged ? from.flaky === true : next.isFlaky === true

  return { from, to: isDeleted || !(isFlaky || isMarkChanged) ? approved : setMark(approved, { ...next, isFlaky }) }
}

/** What the baselines say when everything in a result is saved. */
function savedEntry(result: StoryResult): BaselineEntry | null {
  const approved = approvedEntry(result)

  return result.isFlaky ? setMark(approved, result) : approved
}

/** Always returns an entry. Without one here, the next run would find the mark that an earlier environment has. */
function setMark(
  approved: BaselineEntry | null,
  { acceptedViolations, isFlaky }: Pick<StoryResult, "acceptedViolations" | "isFlaky">
): BaselineEntry {
  const entry = approved ?? { image: null, violations: acceptedViolations }

  return isFlaky ? { ...entry, flaky: true } : entry
}

/** Leaves out the flaky mark, which isn't an approval. Null when nothing else is there. */
function withoutMark(entry: BaselineEntry | null): BaselineEntry | null {
  if (!entry) {
    return null
  }

  return entry.failure ? omit(entry, ["flaky"]) : withoutFailure(pickPicture(entry), entry.violations)
}

/** Works out what is approved after a result's decisions so far. */
function approvedEntry(result: StoryResult): BaselineEntry | null {
  const { acceptedViolations, baseline, decisions, outcome } = withoutHeldApprovals(result)
  const isDecided = Object.values(decisions).includes("accepted")

  if (!isDecided) {
    return withoutMark(baseline)
  }

  const picture = pickPicture(baseline ?? { image: null })

  if (outcome.status === "failed") {
    return { ...picture, violations: acceptedViolations, failure: toRecordedFailure(outcome) }
  }

  if (outcome.status === "removed") {
    return decisions.image === "accepted" ? null : withoutFailure(picture, acceptedViolations)
  }

  const { accessibility, ignored, visual } = outcome

  // Violations accepted before a browser upgrade stay accepted once the story's new image is.
  return withoutFailure(
    decisions.image === "accepted" ? pickPicture({ image: visual.image, ignored }) : picture,
    accessibility.status === "checked" && decisions.violations === "accepted"
      ? countViolations(accessibility.violations)
      : acceptedViolations
  )
}

/** The baseline of a story that no longer fails, or null when nothing else was approved. */
function withoutFailure(picture: ApprovedPicture, violations: BaselineEntry["violations"]): BaselineEntry | null {
  return picture.image === null && isEmptyObject(violations) ? null : { ...picture, violations }
}

function pickPicture({ image, ignored }: ApprovedPicture): ApprovedPicture {
  return { image, ...(ignored && { ignored }) }
}
