import { isEmptyObject, isEqual, omit, pick } from "es-toolkit"
import type { BaselineChange, BaselineEntry, BaselineManifest } from "../contracts/baselines.ts"
import { parseKey } from "../contracts/captureMode.ts"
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
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"
import { changeSlices, headOf, naming, readDifferences, readNamed, someSlice } from "../slicedRun.ts"
import { countViolations } from "./accessibility.ts"
import { canReview, hasFailedAccessibility, hasNewFailure, passes } from "./gate.ts"
import { toRecordedFailure } from "./knownFailures.ts"
import { isOnMain } from "./mainBranch.ts"

/** What a run and git both say when no branch is checked out, or when the project isn't in a git repository. */
const UNKNOWN = "unknown"
const SHORT_COMMIT = 8

/** For this many results, one question to the store finds what is approved. */
const RESULTS_AT_ONCE = 2000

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

/** Finds what someone decides about a result. `saved` is the saved slice that has the result. */
export type FindDecisions = (key: string, saved: RunRecord) => readonly ReviewDecision[]

/** What to decide about every result. */
export interface DecisionRule {
  find: FindDecisions
  /** The stories with a decision of their own. For all others, it only depends on the kind of each result. */
  storyIds: ReadonlySet<string>
}

/** A few decisions, or a rule for the whole run. */
export type Decided = readonly ReviewDecision[] | DecisionRule

const isRule = (decided: Decided): decided is DecisionRule => "storyIds" in decided

/** `saved` is the saved slice that has the result, and `index` is its place in there. */
type ChangeResult = (result: StoryResult, index: number, saved: RunRecord) => StoryResult

/**
 * Records review decisions, and lists the baseline changes that follow from them. Everything that the run already has
 * counts as saved.
 */
export function applyDecisions(run: RunRecord, decisions: readonly ReviewDecision[]): ChangedRun {
  const find = findIn(decisions)
  const decided = { ...run, results: run.results.map((result) => decide(result, find(result.key, run))) }
  const endsWait = !run.answers?.length && holdsBackApprovals(run) && !holdsBackApprovals(decided)
  const changed = endsWait ? releaseHeld(decided) : decided

  return { run: changed, changes: listChanges(run, changed, savedEntry) }
}

/** Looks decisions up by the result that they are about. A run can have thousands of both. */
export function findIn(decisions: Decided): FindDecisions {
  if (isRule(decisions)) {
    return decisions.find
  }

  const byKey = Map.groupBy(decisions, ({ key }) => key)

  return (key) => byKey.get(key) ?? []
}

/** Finds the stories that decisions name. A key starts with the ID of its story. */
export const storiesIn = (decisions: Decided): ReadonlySet<string> =>
  isRule(decisions) ? decisions.storyIds : new Set(decisions.map(({ key }) => parseKey(key).storyId))

const decide = (result: StoryResult, decisions: readonly ReviewDecision[]): StoryResult =>
  decisions
    .filter(({ part }) => (part === "failure" ? canRecordFailure(result) : canReview(result, part)))
    .reduce(decidePart, result)

/** Whether something in the run would still need work after these decisions. */
export function isLeftOpen(run: SlicedRun, decisions: Decided): Promise<boolean> {
  const find = findIn(decisions)

  return someSlice(naming(run, storiesIn(decisions)), ({ results }, saved) =>
    results.some((result) => !passes(decide(result, find(result.key, saved))))
  )
}

const decideWith =
  (find: FindDecisions): ChangeResult =>
  (result, _index, saved) =>
    decide(result, find(result.key, saved))

async function changeResults(
  run: SlicedRun,
  change: ChangeResult,
  /** Whether everyone who had to approve did, so that all approvals count from now on. Without it, the run says that. */
  isAgreed?: boolean
): Promise<SlicedRun> {
  const changed = changeSlices(run, (slice, saved) => ({
    ...slice,
    results: slice.results.map((result, index) => change(result, index, saved))
  }))

  return (isAgreed ?? (await endsWait(run, changed))) ? changeSlices(changed, releaseHeld) : changed
}

/**
 * Approvals that waited for a rejected story count from the moment that nothing is rejected any more. Where several people
 * answer, only they decide when that is.
 */
async function endsWait(run: SlicedRun, changed: SlicedRun): Promise<boolean> {
  const { answers, review } = headOf(run)

  return (
    review !== null &&
    !answers?.length &&
    (await someSlice(run, holdsBackApprovals)) &&
    !(await someSlice(changed, holdsBackApprovals))
  )
}

const releaseHeld = (run: RunRecord): RunRecord => ({
  ...run,
  results: run.results.map((result) => setHeld(result, []))
})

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
  decisions: Decided,
  checkout: Checkout,
  /** Only for a project's first pictures. Before it has any baselines, the main branch can't say which failures are new. */
  earlyApproval?: RunReview
): Promise<SlicedRun> {
  const find = findIn(decisions)
  const isFailure = ({ part }: ReviewDecision) => part === "failure"

  if (!earlyApproval && !isRule(decisions) && decisions.some(isFailure)) {
    checkMainBranch(run)
  }

  checkBranch(run, checkout)

  // Someone else may have decided on other stories since this run was read.
  return records.updateRun(run.id, async (saved) => {
    const latest = naming(saved, storiesIn(decisions))

    if (
      !earlyApproval &&
      isRule(decisions) &&
      (await someSlice(latest, ({ results }, slice) => results.some(({ key }) => find(key, slice).some(isFailure))))
    ) {
      checkMainBranch(run)
    }

    const current = earlyApproval
      ? changeSlices(latest, (slice) => ({
          ...slice,
          earlyApprovals: [...(slice.earlyApprovals ?? []), earlyApproval]
        }))
      : latest

    return updateApproved(records, current, await changeResults(current, decideWith(find)))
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
): Promise<SlicedRun> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, (latest) => applyFlakyMark(records, latest, { storyIds, isFlaky }))
}

/** Changes the mark in the baselines, and returns the run with it, which the caller still has to save. */
export async function applyFlakyMark(
  records: RecordStore,
  saved: SlicedRun,
  { storyIds, isFlaky }: FlakyMark,
  /** False while approvals wait for other people, whatever the mark changes. */
  isAgreed?: false
): Promise<SlicedRun> {
  // Someone can also mark a story in which nothing has changed.
  const run = naming(saved, storyIds)
  const results = await findStories(run, new Set(storyIds))
  const marked = isFlaky ? await findApproved(records, headOf(run), results) : results
  const markedIds = new Set(marked.map(({ storyId }) => storyId))
  const refused = isFlaky && storyIds.find((id) => !markedIds.has(id))

  if (refused) {
    throw new DecisionRefusedError(
      `The story ${refused} can’t be flaky. It has no approved picture yet, or it was removed.`
    )
  }

  const keys = new Set(marked.map(({ key }) => key))
  const mark: ChangeResult = (result) => (keys.has(result.key) ? markFlaky(result, isFlaky) : result)

  return updateApproved(records, run, await changeResults(run, mark, isAgreed))
}

/** Only for a few stories that the run names. */
async function findStories(run: SlicedRun, storyIds: ReadonlySet<string>): Promise<StoryResult[]> {
  const found: StoryResult[] = []

  for await (const [{ results }] of readNamed(run)) {
    found.push(...results.filter(({ storyId }) => storyIds.has(storyId)))
  }

  return found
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
  decisions: Decided,
  review: RunReview,
  checkout: Checkout
): Promise<SlicedRun> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    const reviewed = await reviewRun(records, naming(latest, storiesIn(decisions)), findIn(decisions), review)

    return changeSlices(reviewed, (slice, before) => ({
      ...slice,
      beforeReview: rememberBefore(before, slice, isSamePerson(before.review?.reviewer, review.reviewer))
    }))
  })
}

/** Decides for the whole run, and changes the baselines unless something is rejected. */
async function reviewRun(
  records: RecordStore,
  latest: SlicedRun,
  find: FindDecisions,
  review: RunReview
): Promise<SlicedRun> {
  const current = await takeOutRejected(records, latest, find)
  const decided = await changeResults(current, decideWith(find))
  const reviewed = changeSlices(decided, (slice) => ({ ...slice, review }))

  return (await someSlice(reviewed, holdsBackApprovals))
    ? changeSlices(reviewed, (slice, saved) => holdNewApprovals(slice, current.change(saved)))
    : approveResults(
        records,
        changeSlices(current, (slice) => ({ ...slice, review })),
        decideWith(find)
      )
}

/** The terminal puts an accepted story in the baselines straight away, so rejecting it now takes it out again. */
export async function takeOutRejected(records: RecordStore, run: SlicedRun, find: FindDecisions): Promise<SlicedRun> {
  const findTakenBack = ({ key, decisions }: StoryResult, saved: RunRecord) =>
    find(key, saved).filter(({ part, decision }) => decision === "rejected" && decisions[part] === "accepted")

  const isAnyTakenBack = await someSlice(run, ({ results }, saved) =>
    results.some((result) => findTakenBack(result, saved).length > 0)
  )

  if (!isAnyTakenBack) {
    return run
  }

  const changed = await changeResults(run, (result, _index, saved) => decide(result, findTakenBack(result, saved)))

  return updateApproved(records, run, changed, { takesBack: true })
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
export const approveResults = async (records: RecordStore, run: SlicedRun, change: ChangeResult): Promise<SlicedRun> =>
  updateApproved(records, run, await changeResults(run, change, true))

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
): Promise<SlicedRun> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    const { beforeReview, review } = headOf(latest)

    if (!review || !beforeReview) {
      throw new DecisionRefusedError("This run has no review that you can take back.")
    }

    if (!isSamePerson(review.reviewer, reviewer)) {
      const name = review.reviewer?.name ?? "Someone else"

      throw new DecisionRefusedError(`${name} reviewed this run last, so only they can take that review back.`)
    }

    return restoreBefore(records, latest)
  })
}

/** Brings a run and the baselines back to how they were before the last review. */
export async function restoreBefore(records: RecordStore, latest: SlicedRun): Promise<SlicedRun> {
  const reopened = changeSlices(latest, (slice) => ({ ...slice, review: slice.beforeReview?.review ?? null }))

  const restored = await updateApproved(
    records,
    reopened,
    await changeResults(reopened, (result, _index, { beforeReview }) => restoreDecisions(result, beforeReview)),
    { takesBack: true, check: checkUnchanged, checkFirst: () => checkNewestCommit(records, headOf(latest)) }
  )

  // The next run of the branch shows the same changes again, so it has to replace this one.
  return changeSlices(restored, (slice, saved) => ({
    ...omit(slice, ["beforeReview", "decisionCommits"]),
    ...pick(latest.change(saved), ["decisionCommits"])
  }))
}

function restoreDecisions(result: StoryResult, beforeReview: BeforeReview | undefined): StoryResult {
  const before = beforeReview?.results[result.key]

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
  /** Throws if the change of a slice can't be saved. */
  check?: (before: RunRecord, changed: RunRecord, baselines: BaselineManifest["entries"]) => void
  /** Rejects if nothing can be saved. It runs only when there is something to save. */
  checkFirst?: () => Promise<void>
}

/**
 * Brings what a change to a run approves into the baselines. Returns the changed run, which the caller still has to save.
 * It only reads the baselines of the results that change, because a large project has too many to read them all for each
 * approval.
 */
async function updateApproved(
  records: RecordStore,
  run: SlicedRun,
  changed: SlicedRun,
  { takesBack = false, check, checkFirst }: ApprovalOptions = {}
): Promise<SlicedRun> {
  const { project, branch, commit, environment } = headOf(run)
  const scope = { project, branch, commit, environment }

  /** The store can start again, so this can run more than once. */
  async function* listApproved(): AsyncGenerator<BaselineChange, void> {
    let isFirst = true

    for await (const group of groupChanged(run, changed)) {
      const keys = group.flatMap((slice) => slice.keys)
      const entries = (await records.loadBaselines(scope, keys))?.entries ?? {}
      group.forEach(({ before, after }) => check?.(before, after, entries))

      const changes = group.flatMap(({ before, after }) =>
        listChanges(before, after, ({ key }) => entries[key] ?? null)
      )

      if (isFirst && changes.length > 0) {
        await checkFirst?.()
        isFirst = false
      }

      yield* changes
    }
  }

  const saved = await records.updateBaselines(scope, { [Symbol.asyncIterator]: listApproved }, { takesBack })

  return saved === null
    ? changed
    : changeSlices(changed, (slice) => ({ ...slice, decisionCommits: [...(slice.decisionCommits ?? []), saved] }))
}

interface ChangedSlice {
  before: RunRecord
  after: RunRecord
  /** The keys of the results that change. */
  keys: readonly string[]
}

/** Reads the slices that change, a few at once, so that a large run doesn't ask the baselines for each of them. */
async function* groupChanged(run: SlicedRun, changed: SlicedRun): AsyncIterable<readonly ChangedSlice[]> {
  let group: ChangedSlice[] = []
  let count = 0

  for await (const [after, saved] of readDifferences(changed, run)) {
    const before = run.change(saved)
    const keys = before.results.flatMap((result, index) => (after.results[index] === result ? [] : [result.key]))

    if (keys.length > 0) {
      group.push({ before, after, keys })
      count += keys.length
    }

    if (count >= RESULTS_AT_ONCE) {
      yield group
      group = []
      count = 0
    }
  }

  if (group.length > 0) {
    yield group
  }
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
