import { isEqual, mapValues, mergeWith, omit, union } from "es-toolkit"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { Author, BeforeReview, RunAnswer, RunRecord, RunReview, UnownedApprovals } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"
import { changeSlices, everySlice, headOf, naming, perSlice, readKinds, readNamed, someSlice } from "../slicedRun.ts"
import { listUnownedApprovals } from "../unownedApprovals.ts"
import {
  applyFlakyMark,
  approveResults,
  checkBranch,
  findIn,
  holdsBackApprovals,
  rememberBefore,
  restoreBefore,
  storiesIn,
  takeOutRejected,
  type Checkout,
  type Decided,
  type FlakyMark
} from "./decisions.ts"
import {
  acceptFailures,
  addDecisions,
  approvesAll,
  canPass,
  dropRejections,
  hasRejected,
  isAllApproved,
  listUnbacked,
  listUnowned,
  mergeDecisions,
  reopen
} from "./ownDecisions.ts"

/** Someone who was asked to review a run. */
export interface Asked {
  personId: string
  /** The run doesn't wait for them. */
  isOptional: boolean
}

export interface Panel {
  /** The person who answers. */
  personId: string
  asked: readonly Asked[]
}

/** What a change to the answers or the reviewers means for a run. */
export type Settled = "approved" | "rejected" | "waiting"

/** Finds everyone's answers, with what they decided about the results of one saved slice. */
type FindAnswers = (saved: RunRecord) => readonly RunAnswer[]

const savedAnswers: FindAnswers = ({ answers = [] }) => answers

/**
 * Saves what one of several people says about a run. While a required reviewer hasn't approved it, approvals are only saved
 * with the run. The last one who approves puts all of them into the baselines.
 */
export async function saveAnswer(
  records: RecordStore,
  run: RunRecord,
  decisions: Decided,
  review: RunReview,
  checkout: Checkout,
  { personId, asked }: Panel
): Promise<SlicedRun> {
  checkBranch(run, checkout)

  // Two people can answer at the same time, so this starts from what is saved by now.
  return records.updateRun(run.id, async (current) => {
    const latest = naming(current, storiesIn(decisions))
    const find = findIn(decisions)
    const findMine = (saved: RunRecord) => savedAnswers(saved).find((answer) => answer.personId === personId)
    const findOthers: FindAnswers = (saved) => savedAnswers(saved).filter((answer) => answer.personId !== personId)
    const isOptional = isOptionalFor(asked, personId)
    const isAlone = await decidesAlone(latest, findOthers, asked, personId)

    const findOwn = perSlice((saved) => {
      const known = { ...(isAlone && listUnowned(saved, savedAnswers(saved))), ...findMine(saved)?.decisions }

      return addDecisions(saved, known, find)
    })

    const isOpinion = isOptional && (await someSlice(latest, (_, saved) => hasRejected(findOwn(saved))))

    const findAnswers = perSlice((saved): readonly RunAnswer[] => [
      ...findOthers(saved),
      { ...review, personId, verdict: null, decisions: findOwn(saved) }
    ])

    const findUnowned = perSlice((saved) => listUnownedApprovals(saved, savedAnswers(saved)))

    const kept = isOpinion
      ? await takeOutUnbacked(records, latest, await countAnswers(latest, findAnswers, asked), findUnowned)
      : await takeOutRejected(records, latest, find)

    const next = await judgeRun(kept, savedAnswers, findAnswers, asked)

    // An opinion holds nothing up, so the run goes on as it is.
    if (isOpinion && (await everySlice(next.run, (slice, saved) => isEqual(slice.results, saved.results)))) {
      // Unless they were the only one who had approved it.
      const isWithdrawn =
        (await hasCounted(latest, savedAnswers, asked)) && !(await hasCounted(latest, findAnswers, asked))

      return changeSlices(latest, (slice, saved) => ({
        ...slice,
        answers: next.run.change(saved).answers ?? [],
        review: isWithdrawn ? null : slice.review
      }))
    }

    const withReview = (changed: SlicedRun) => changeSlices(changed, (slice) => ({ ...slice, review }))
    const agreed = withReview(next.agreed)

    // Without anyone else, each approval counts right away, also while other pictures are still open.
    const counts =
      next.settled === "approved" || (isAlone && !isOpinion && !(await someSlice(agreed, holdsBackApprovals)))

    const saved = counts ? await approveAs(records, withReview(kept), agreed) : withReview(next.run)
    const answered = counts && isAlone ? (await judgeRun(saved, findAnswers, findAnswers, asked)).run : next.run
    const isReviewed = counts || (isAlone && !isOpinion) || next.settled === "rejected"

    return changeSlices(saved, (slice, before) => ({
      ...slice,
      answers: answered.change(before).answers ?? [],
      review: isReviewed ? review : null,
      beforeReview: isOpinion ? before.beforeReview : rememberAnswer(before, slice, personId, findUnowned(before))
    }))
  })
}

/** Remembers how a slice was before this person answered. Several answers of one person in a row are one review. */
function rememberAnswer(
  before: RunRecord,
  changed: RunRecord,
  personId: string,
  unowned: UnownedApprovals
): BeforeReview {
  const { beforeReview } = before
  const answers = savedAnswers(before)
  const isSameReview = beforeReview?.personId === personId
  const answer = isSameReview ? beforeReview.answer : answers.find((candidate) => candidate.personId === personId)

  return {
    ...rememberBefore(before, changed, isSameReview),
    // A review that comes from the answers goes with them.
    ...(!isSameReview && answers.length > 0 && { review: null }),
    personId,
    unowned: (isSameReview ? beforeReview.unowned : undefined) ?? unowned,
    ...(answer && { answer })
  }
}

/**
 * Takes back what this person said, so that they can say something else. Whoever answered last also undoes what that put
 * into the baselines. After someone else's answer, only a rejection can go, and everything that is in the baselines stays.
 */
export async function takeAnswerBack(
  records: RecordStore,
  run: RunRecord,
  checkout: Checkout,
  { personId, asked }: Panel
): Promise<SlicedRun> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    const head = headOf(latest)
    const mine = savedAnswers(head).find((answer) => answer.personId === personId)
    const findOthers: FindAnswers = (saved) => savedAnswers(saved).filter((answer) => answer.personId !== personId)
    const findUnowned = perSlice((saved) => listUnownedApprovals(saved, savedAnswers(saved)))
    const isLast = head.beforeReview?.personId === personId

    if (mine?.isOpinion && !isLast) {
      const left = await takeOutUnbacked(records, latest, await countAnswers(latest, findOthers, asked), findUnowned)

      return left === latest
        ? changeSlices(latest, (slice, saved) => ({ ...slice, answers: findOthers(saved) }))
        : withoutReview((await judgeRun(left, savedAnswers, findOthers, asked)).run)
    }

    if (mine?.verdict === "rejected" && !isLast) {
      const next = await judgeRun(latest, savedAnswers, findOthers, asked)
      const left = await endWait(records, latest, next)

      // Nobody can take back what someone else has settled.
      return next.settled === "approved" ? withoutTakingBack(left) : left
    }

    checkLast(head, mine)
    const earlier = await restoreBefore(records, latest)

    // They can have answered before someone else did, and that still counts. Whoever takes a rejection back takes back an
    // earlier one with it, because otherwise nothing would change.
    const isStillRejected =
      mine?.verdict === "rejected" &&
      (await someSlice(latest, (_, { beforeReview }) => hasRejected(beforeReview?.answer?.decisions ?? {})))

    const findAnswers = perSlice((saved): readonly RunAnswer[] => {
      const answer = isStillRejected ? undefined : saved.beforeReview?.answer

      return answer ? [...findOthers(saved), answer] : findOthers(saved)
    })

    const findStaying = perSlice((saved) => mergeUnowned(saved.beforeReview?.unowned, findUnowned(saved)))
    const counted = await countAnswers(latest, findAnswers, asked)
    const restored = await takeOutUnbacked(records, earlier, counted, findStaying)
    const next = await judgeRun(restored, savedAnswers, findAnswers, asked)

    // Someone can have reviewed the run before several people could.
    return findAnswers(latest.saved.head).length === 0 ? next.run : endWait(records, restored, next)
  })
}

const withoutReview = (run: SlicedRun) => changeSlices(run, (slice) => ({ ...slice, review: null }))

const withoutTakingBack = (run: SlicedRun) => changeSlices(run, (slice) => omit(slice, ["beforeReview"]))

/** Someone else can have taken their answer back since, and what they had approved stays. */
const mergeUnowned = (earlier: UnownedApprovals = {}, now: UnownedApprovals): UnownedApprovals =>
  mergeWith({ ...earlier }, now, (one = [], other = []) => union(one, other))

/** Throws unless this person was the last one who decided something. */
function checkLast({ answers = [], beforeReview }: RunRecord, mine: RunAnswer | undefined): void {
  if (!mine || !beforeReview) {
    throw new DecisionRefusedError("This run has no review that you can take back.")
  }

  if (beforeReview.personId !== mine.personId) {
    throw new DecisionRefusedError(
      `${nameOfLast(answers, beforeReview.personId)} reviewed this run last, so only they can take that review back.`
    )
  }
}

/** Whether this person's answer can still be taken back. A rejection always can, because it holds the run up. */
export function canTakeBack({ answers = [], beforeReview, isClosed }: RunRecord, personId: string): boolean {
  const mine = answers.find((answer) => answer.personId === personId)

  return !isClosed && mine !== undefined && (mine.verdict === "rejected" || beforeReview?.personId === personId)
}

/** Whether a run that waits is over with these reviewers. A changed list can be all that it still waited for. */
export async function settle(run: SlicedRun, asked: readonly Asked[]): Promise<Settled> {
  const { answers = [], review } = headOf(run)

  return review || answers.length === 0 ? "waiting" : (await judgeRun(run, savedAnswers, savedAnswers, asked)).settled
}

/** Ends the wait of a run after someone changed its reviewers. Everything that was approved then counts. */
export async function saveSettled(
  records: RecordStore,
  run: RunRecord,
  checkout: Checkout,
  asked: readonly Asked[]
): Promise<SlicedRun> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    if ((await settle(latest, asked)) === "waiting") {
      return latest
    }

    // Nobody can take back what someone else has settled.
    return withoutTakingBack(await endWait(records, latest, await judgeRun(latest, savedAnswers, savedAnswers, asked)))
  })
}

/**
 * An optional reviewer can reject what they were the only one to approve. That holds nobody up, but it no longer counts as
 * approved either.
 */
async function takeOutUnbacked(
  records: RecordStore,
  run: SlicedRun,
  findCounted: FindAnswers,
  findUnowned: (saved: RunRecord) => UnownedApprovals
): Promise<SlicedRun> {
  const listUnbackedIn = perSlice((saved) => listUnbacked(run.change(saved), findCounted(saved), findUnowned(saved)))

  if (!(await someSlice(run, (_, saved) => listUnbackedIn(saved).length > 0))) {
    return run
  }

  const findUnbacked = perSlice((saved) => findIn(listUnbackedIn(saved)))
  const left = await takeOutRejected(records, run, (key, saved) => findUnbacked(saved)(key, saved))

  return changeSlices(left, (slice, saved) => reopen(slice, listUnbackedIn(saved)))
}

/**
 * Marks stories as flaky for everyone, or takes the mark away. That can be all that a run still waited for, or open one
 * again.
 */
export async function saveSharedFlakyMark(
  records: RecordStore,
  run: RunRecord,
  mark: FlakyMark,
  checkout: Checkout,
  asked: readonly Asked[]
): Promise<SlicedRun> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    const isAnswered = savedAnswers(headOf(latest)).length > 0

    if (!isAnswered && isFree(asked)) {
      return applyFlakyMark(records, latest, mark)
    }

    const marked = await applyFlakyMark(records, latest, mark, false)

    // Someone rejected it before several people could review it. Without that rejection, it waits for everyone.
    if (!isAnswered) {
      const isReleased = (await someSlice(latest, holdsBackApprovals)) && !(await someSlice(marked, holdsBackApprovals))

      return isReleased ? withoutReview(marked) : marked
    }

    const keys = await listNewlyFlaky(marked)
    const findAnswers = perSlice((saved) => savedAnswers(saved).map((answer) => dropRejections(answer, keys)))

    const current = changeSlices(marked, (slice) =>
      slice.beforeReview ? { ...slice, beforeReview: excuseBefore(slice.beforeReview, keys) } : slice
    )

    const next = await judgeRun(current, findAnswers, findAnswers, asked)
    const ended = await endWait(records, current, next)
    const wasSettled = (await judgeRun(latest, savedAnswers, savedAnswers, asked)).settled === "approved"

    // Nobody can take back what someone else has settled.
    return next.settled === "approved" && !wasSettled ? withoutTakingBack(ended) : ended
  })
}

/** Someone named these stories, so there are only a few. */
async function listNewlyFlaky(marked: SlicedRun): Promise<ReadonlySet<string>> {
  const keys = new Set<string>()

  for await (const [{ results }, saved] of readNamed(marked)) {
    results
      .filter(({ isFlaky }, index) => isFlaky && !saved.results[index]!.isFlaky)
      .forEach(({ key }) => keys.add(key))
  }

  return keys
}

/** Taking a review back doesn't bring the rejection of a flaky picture back. */
function excuseBefore(before: BeforeReview, keys: ReadonlySet<string>): BeforeReview {
  return {
    ...before,
    results: mapValues(before.results, (result, key) =>
      result.decisions.image === "rejected" && keys.has(key)
        ? { ...result, decisions: { ...result.decisions, image: null } }
        : result
    ),
    ...(before.answer && { answer: dropRejections(before.answer, keys) })
  }
}

interface JudgedRun {
  /** What everyone's decisions make of it while it waits. Nothing of that is in the baselines yet. */
  run: SlicedRun
  /** The same once it is approved. How a story fails is only recorded then. */
  agreed: SlicedRun
  settled: Settled
}

/** Works out what a run says with these answers. `findBefore` finds the ones that it has had until now. */
async function judgeRun(
  run: SlicedRun,
  findBefore: FindAnswers,
  findAnswers: FindAnswers,
  asked: readonly Asked[]
): Promise<JudgedRun> {
  const findCounted = await countAnswers(run, findAnswers, asked)

  const merged = changeSlices(run, (slice, saved) => ({
    ...slice,
    results: mergeDecisions(slice, findBefore(saved), findCounted(saved))
  }))

  const agreed = changeSlices(merged, (slice, saved) => ({
    ...slice,
    results: acceptFailures(slice, findCounted(saved))
  }))

  // What one person decides can be all that is missing for another one, such as the reason to ignore an issue.
  const { isApproved, verdicts } = await findVerdicts(agreed, findAnswers)
  const counted = new Set(findCounted(run.saved.head).map(({ personId }) => personId))

  const judged = perSlice((saved) =>
    findAnswers(saved).map((answer): RunAnswer => ({
      ...omit(answer, ["isOpinion"]),
      verdict: verdicts.get(answer.personId) ?? null,
      ...(!counted.has(answer.personId) && { isOpinion: true })
    }))
  )

  const settled = judge(judged(run.saved.head), asked)
  const withAnswers = (slice: RunRecord, saved: RunRecord) => ({ ...slice, answers: judged(saved) })

  return {
    run: changeSlices(merged, withAnswers),
    agreed: changeSlices(agreed, withAnswers),
    settled: settled === "approved" && !isApproved ? "waiting" : settled
  }
}

interface Verdicts {
  /** Whether everything in the run is approved, so that nothing holds it up anymore. */
  isApproved: boolean
  /** What each person says about the whole run. Null while they haven't decided on everything. */
  verdicts: ReadonlyMap<string, RunAnswer["verdict"]>
}

async function findVerdicts(run: SlicedRun, findAnswers: FindAnswers): Promise<Verdicts> {
  const rejecting = new Set<string>()
  const undecided = new Set<string>()
  let isApproved = true
  let passes = true

  for await (const [slice, saved] of readKinds(run)) {
    isApproved &&= isAllApproved(slice)
    passes &&= canPass(slice)

    for (const { decisions, personId } of findAnswers(saved)) {
      if (hasRejected(decisions)) {
        rejecting.add(personId)
      }

      if (!approvesAll(slice, decisions)) {
        undecided.add(personId)
      }
    }
  }

  function findVerdict(personId: string): RunAnswer["verdict"] {
    if (rejecting.has(personId)) {
      return "rejected"
    }

    if (undecided.has(personId)) {
      return null
    }

    return passes ? "approved" : "rejected"
  }

  return {
    isApproved,
    verdicts: new Map(findAnswers(run.saved.head).map(({ personId }) => [personId, findVerdict(personId)]))
  }
}

/** Saves a judged run without a new answer. `current` is the run that it was made from. */
async function endWait(
  records: RecordStore,
  current: SlicedRun,
  { agreed, run, settled }: JudgedRun
): Promise<SlicedRun> {
  const answers = savedAnswers(headOf(run))

  const last =
    answers.findLast(({ verdict }) => verdict === settled) ??
    (settled === "approved" ? answers.findLast(({ isOpinion }) => !isOpinion) : undefined)

  if (!last) {
    return withoutReview(run)
  }

  const { reviewer, submittedAt, note } = last
  const ended = settled === "approved" ? await approveAs(records, current, agreed) : run

  return changeSlices(ended, (slice) => ({ ...slice, review: { reviewer, submittedAt, note } }))
}

/** Puts the approvals of a judged run into the baselines. */
async function approveAs(records: RecordStore, current: SlicedRun, judged: SlicedRun): Promise<SlicedRun> {
  const approved = await approveResults(
    records,
    current,
    (_result, index, saved) => judged.change(saved).results[index]!
  )

  return changeSlices(approved, (slice, saved) => ({ ...slice, answers: judged.change(saved).answers ?? [] }))
}

/** Leaves out the opinions. An optional reviewer who rejects something holds nobody up. */
async function countAnswers(run: SlicedRun, findAnswers: FindAnswers, asked: readonly Asked[]): Promise<FindAnswers> {
  const opinions = new Set<string>()

  // Only what an optional reviewer says can be an opinion.
  if (findAnswers(run.saved.head).some(({ personId }) => isOptionalFor(asked, personId))) {
    for await (const [, saved] of readKinds(run)) {
      findAnswers(saved)
        .filter(({ decisions, personId }) => isOptionalFor(asked, personId) && hasRejected(decisions))
        .forEach(({ personId }) => opinions.add(personId))
    }
  }

  return perSlice((saved) => findAnswers(saved).filter(({ personId }) => !opinions.has(personId)))
}

const hasCounted = async (run: SlicedRun, findAnswers: FindAnswers, asked: readonly Asked[]) =>
  (await countAnswers(run, findAnswers, asked))(run.saved.head).length > 0

/** Whether what this person approves counts right away, because no one else has to approve the same pictures. */
async function decidesAlone(
  run: SlicedRun,
  findOthers: FindAnswers,
  asked: readonly Asked[],
  personId: string
): Promise<boolean> {
  const findCounted = await countAnswers(run, findOthers, asked)

  // While nobody has to answer, the approvals of different people add up.
  return isFree(asked)
    ? !(await someSlice(run, (_, saved) => findCounted(saved).some(({ decisions }) => hasRejected(decisions))))
    : !isOptionalFor(asked, personId) && findCounted(run.saved.head).length === 0 && !waitsForOthers(asked, personId)
}

/** Whether a run waits for nobody in particular. */
const isFree = (asked: readonly Asked[]) => asked.every(({ isOptional }) => isOptional)

const isOptionalFor = (asked: readonly Asked[], personId: string) =>
  asked.some((person) => person.personId === personId && person.isOptional)

const waitsForOthers = (asked: readonly Asked[], personId: string) =>
  asked.some((person) => person.personId !== personId && !person.isOptional)

/** What everyone said whose word counts: whom the run waits for, and who answered without being asked. */
function listVerdicts(answers: readonly RunAnswer[], asked: readonly Asked[]): readonly RunAnswer["verdict"][] {
  const verdictOf = new Map(answers.map(({ personId, verdict }) => [personId, verdict]))
  const known = new Set(asked.map(({ personId }) => personId))

  return [
    ...asked.flatMap(({ personId, isOptional }) => (isOptional ? [] : [verdictOf.get(personId) ?? null])),
    ...answers.flatMap(({ personId, verdict }) => (known.has(personId) || verdict === null ? [] : [verdict]))
  ]
}

/** One approval is enough, once nobody whose word counts is against it or still has to answer. */
function judge(answers: readonly RunAnswer[], asked: readonly Asked[]): Settled {
  const verdicts = listVerdicts(answers, asked)

  if (verdicts.includes(null)) {
    return "waiting"
  }

  if (verdicts.includes("rejected")) {
    return "rejected"
  }

  // While nobody has to answer, the approvals of different people add up.
  const isEnough = ({ isOpinion, verdict }: RunAnswer) => verdict === "approved" || (!isOpinion && isFree(asked))

  return answers.some(isEnough) ? "approved" : "waiting"
}

function nameOfLast(answers: readonly RunAnswer[], personId: string | undefined): string {
  const last: Author | null = answers.find((answer) => answer.personId === personId)?.reviewer ?? null

  return last?.name ?? "Someone else"
}
