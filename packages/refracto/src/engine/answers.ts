import { isEqual, mapValues, mergeWith, omit, union } from "es-toolkit"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { Author, BeforeReview, RunAnswer, RunRecord, RunReview, UnownedApprovals } from "../contracts/runRecord.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"
import {
  applyFlakyMark,
  approveResults,
  checkBranch,
  holdsBackApprovals,
  rememberBefore,
  restoreBefore,
  takeOutRejected,
  type Checkout,
  type FlakyMark,
  type ReviewDecision
} from "./decisions.ts"
import {
  acceptFailures,
  addDecisions,
  dropRejections,
  findVerdict,
  hasRejected,
  isAllApproved,
  listUnbacked,
  listUnowned,
  listUnownedApprovals,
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

/**
 * Saves what one of several people says about a run. While a required reviewer hasn't approved it, approvals are only saved
 * with the run. The last one who approves puts all of them into the baselines.
 */
export async function saveAnswer(
  records: RecordStore,
  run: RunRecord,
  decisions: readonly ReviewDecision[],
  review: RunReview,
  checkout: Checkout,
  { personId, asked }: Panel
): Promise<RunRecord> {
  checkBranch(run, checkout)

  // Two people can answer at the same time, so this starts from what is saved by now.
  return records.updateRun(run.id, async (latest) => {
    const before = latest.answers ?? []
    const mine = before.find((answer) => answer.personId === personId)
    const others = before.filter((answer) => answer !== mine)
    const isOptional = isOptionalFor(asked, personId)
    const isAlone = decidesAlone(others, asked, personId)
    const known = { ...(isAlone && listUnowned(latest, before)), ...mine?.decisions }
    const own = addDecisions(latest, known, decisions)
    const isOpinion = isOptional && hasRejected(own)
    const answers = [...others, { ...review, personId, verdict: null, decisions: own }]

    const unowned = listUnownedApprovals(latest, before)

    const current = isOpinion
      ? await takeOutUnbacked(records, latest, countAnswers(answers, asked), unowned)
      : await takeOutRejected(records, latest, decisions)

    const next = judgeRun(current, before, answers, asked)

    // An opinion holds nothing up, so the run goes on as it is.
    if (isOpinion && isEqual(next.run.results, latest.results)) {
      // Unless they were the only one who had approved it.
      const isWithdrawn = countAnswers(before, asked).length > 0 && countAnswers(answers, asked).length === 0

      return { ...latest, answers: next.run.answers, review: isWithdrawn ? null : latest.review }
    }

    const agreed = { ...next.agreed, review }
    // Without anyone else, each approval counts right away, also while other pictures are still open.
    const counts = next.settled === "approved" || (isAlone && !isOpinion && !holdsBackApprovals(agreed))
    const saved = counts ? await approveAs(records, { ...current, review }, agreed) : { ...next.run, review }
    const isSameReview = latest.beforeReview?.personId === personId
    const answer = isSameReview ? latest.beforeReview?.answer : mine

    return {
      ...saved,
      answers: counts && isAlone ? judgeRun(saved, answers, answers, asked).run.answers : next.run.answers,
      review: counts || (isAlone && !isOpinion) || next.settled === "rejected" ? review : null,
      beforeReview: isOpinion
        ? latest.beforeReview
        : {
            ...rememberBefore(latest, saved, isSameReview),
            // A review that comes from the answers goes with them.
            ...(!isSameReview && before.length > 0 && { review: null }),
            personId,
            unowned: (isSameReview ? latest.beforeReview?.unowned : undefined) ?? unowned,
            ...(answer && { answer })
          }
    }
  })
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
): Promise<RunRecord> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    const before = latest.answers ?? []
    const mine = before.find((answer) => answer.personId === personId)
    const others = before.filter((answer) => answer !== mine)

    const unowned = listUnownedApprovals(latest, before)

    if (mine?.isOpinion && latest.beforeReview?.personId !== personId) {
      const left = await takeOutUnbacked(records, latest, countAnswers(others, asked), unowned)

      return left === latest
        ? { ...latest, answers: others }
        : { ...judgeRun(left, before, others, asked).run, review: null }
    }

    if (mine?.verdict === "rejected" && latest.beforeReview?.personId !== personId) {
      const next = judgeRun(latest, before, others, asked)
      const left = await endWait(records, latest, next)

      // Nobody can take back what someone else has settled.
      return next.settled === "approved" ? omit(left, ["beforeReview"]) : left
    }

    const last = checkLast(latest, mine)
    const earlier = await restoreBefore(records, latest, last)
    // They can have answered before someone else did, and that still counts. Whoever takes a rejection back takes back an
    // earlier one with it, because otherwise nothing would change.
    const isStillRejected = mine?.verdict === "rejected" && last.answer && hasRejected(last.answer.decisions)
    const answers = last.answer && !isStillRejected ? [...others, last.answer] : others
    const stays = mergeUnowned(last.unowned, unowned)
    const restored = await takeOutUnbacked(records, earlier, countAnswers(answers, asked), stays)
    const next = judgeRun(restored, before, answers, asked)

    // Someone can have reviewed the run before several people could.
    return answers.length === 0 ? next.run : endWait(records, restored, next)
  })
}

/** Someone else can have taken their answer back since, and what they had approved stays. */
const mergeUnowned = (earlier: UnownedApprovals = {}, now: UnownedApprovals): UnownedApprovals =>
  mergeWith({ ...earlier }, now, (one = [], other = []) => union(one, other))

/** Throws unless this person was the last one who decided something. Returns how the run was before that. */
function checkLast(
  { answers = [], beforeReview }: RunRecord,
  mine: RunAnswer | undefined
): NonNullable<RunRecord["beforeReview"]> {
  if (!mine || !beforeReview) {
    throw new DecisionRefusedError("This run has no review that you can take back.")
  }

  if (beforeReview.personId !== mine.personId) {
    throw new DecisionRefusedError(
      `${nameOfLast(answers, beforeReview.personId)} reviewed this run last, so only they can take that review back.`
    )
  }

  return beforeReview
}

/** Whether this person's answer can still be taken back. A rejection always can, because it holds the run up. */
export function canTakeBack({ answers = [], beforeReview, isClosed }: RunRecord, personId: string): boolean {
  const mine = answers.find((answer) => answer.personId === personId)

  return !isClosed && mine !== undefined && (mine.verdict === "rejected" || beforeReview?.personId === personId)
}

/** Whether a run that waits is over with these reviewers. A changed list can be all that it still waited for. */
export function settle(run: RunRecord, asked: readonly Asked[]): Settled {
  const answers = run.answers ?? []

  return run.review || answers.length === 0 ? "waiting" : judgeRun(run, answers, answers, asked).settled
}

/** Ends the wait of a run after someone changed its reviewers. Everything that was approved then counts. */
export async function saveSettled(
  records: RecordStore,
  run: RunRecord,
  checkout: Checkout,
  asked: readonly Asked[]
): Promise<RunRecord> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    if (settle(latest, asked) === "waiting") {
      return latest
    }

    const answers = latest.answers ?? []

    // Nobody can take back what someone else has settled.
    return omit(await endWait(records, latest, judgeRun(latest, answers, answers, asked)), ["beforeReview"])
  })
}

/**
 * An optional reviewer can reject what they were the only one to approve. That holds nobody up, but it no longer counts as
 * approved either.
 */
async function takeOutUnbacked(
  records: RecordStore,
  run: RunRecord,
  counted: readonly RunAnswer[],
  unowned: UnownedApprovals
): Promise<RunRecord> {
  const unbacked = listUnbacked(run, counted, unowned)

  return unbacked.length > 0 ? reopen(await takeOutRejected(records, run, unbacked), unbacked) : run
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
): Promise<RunRecord> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    if (!latest.answers?.length && isFree(asked)) {
      return applyFlakyMark(records, latest, mark)
    }

    const marked = await applyFlakyMark(records, latest, mark, false)

    // Someone rejected it before several people could review it. Without that rejection, it waits for everyone.
    if (!latest.answers?.length) {
      return holdsBackApprovals(latest) && !holdsBackApprovals(marked) ? { ...marked, review: null } : marked
    }

    const wasFlaky = new Map(latest.results.map(({ key, isFlaky = false }) => [key, isFlaky]))
    const keys = new Set(marked.results.flatMap(({ key, isFlaky }) => (isFlaky && !wasFlaky.get(key) ? [key] : [])))
    const answers = latest.answers.map((answer) => dropRejections(answer, keys))
    const { beforeReview } = marked

    const current = { ...marked, ...(beforeReview && { beforeReview: excuseBefore(beforeReview, keys) }) }

    const next = judgeRun(current, answers, answers, asked)
    const ended = await endWait(records, current, next)

    const wasSettled = judgeRun(latest, latest.answers, latest.answers, asked).settled === "approved"

    // Nobody can take back what someone else has settled.
    return next.settled === "approved" && !wasSettled ? omit(ended, ["beforeReview"]) : ended
  })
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
  run: RunRecord
  /** The same once it is approved. How a story fails is only recorded then. */
  agreed: RunRecord
  settled: Settled
}

/** Works out what a run says with these answers. `before` are the ones that it has had until now. */
function judgeRun(
  run: RunRecord,
  before: readonly RunAnswer[],
  answers: readonly RunAnswer[],
  asked: readonly Asked[]
): JudgedRun {
  const counted = countAnswers(answers, asked)
  const merged = { ...run, results: mergeDecisions(run, before, counted) }
  const agreed = { ...merged, results: acceptFailures(merged, counted) }

  // What one person decides can be all that is missing for another one, such as the reason to ignore an issue.
  const judged = answers.map((answer): RunAnswer => ({
    ...omit(answer, ["isOpinion"]),
    verdict: findVerdict(agreed, answer.decisions),
    ...(!counted.includes(answer) && { isOpinion: true })
  }))

  const settled = judge(judged, asked)

  return {
    run: { ...merged, answers: judged },
    agreed: { ...agreed, answers: judged },
    settled: settled === "approved" && !isAllApproved(agreed) ? "waiting" : settled
  }
}

/** Saves a judged run without a new answer. `current` is the run that it was made from. */
async function endWait(
  records: RecordStore,
  current: RunRecord,
  { agreed, run, settled }: JudgedRun
): Promise<RunRecord> {
  const last =
    run.answers?.findLast(({ verdict }) => verdict === settled) ??
    (settled === "approved" ? run.answers?.findLast(({ isOpinion }) => !isOpinion) : undefined)

  if (!last) {
    return { ...run, review: null }
  }

  const { reviewer, submittedAt, note } = last
  const review = { reviewer, submittedAt, note }

  return settled === "approved" ? { ...(await approveAs(records, current, agreed)), review } : { ...run, review }
}

/** Puts the approvals of a judged run into the baselines. */
async function approveAs(records: RecordStore, current: RunRecord, judged: RunRecord): Promise<RunRecord> {
  const byKey = new Map(judged.results.map((result) => [result.key, result]))
  const approved = await approveResults(records, current, (result) => byKey.get(result.key) ?? result)

  return { ...approved, ...(judged.answers && { answers: judged.answers }) }
}

/** Leaves out the opinions. An optional reviewer who rejects something holds nobody up. */
const countAnswers = (answers: readonly RunAnswer[], asked: readonly Asked[]) =>
  answers.filter(({ personId, decisions }) => !isOptionalFor(asked, personId) || !hasRejected(decisions))

/** Whether what this person approves counts right away, because no one else has to approve the same pictures. */
function decidesAlone(others: readonly RunAnswer[], asked: readonly Asked[], personId: string): boolean {
  const counted = countAnswers(others, asked)

  // While nobody has to answer, the approvals of different people add up.
  return isFree(asked)
    ? !counted.some(({ decisions }) => hasRejected(decisions))
    : !isOptionalFor(asked, personId) && counted.length === 0 && !waitsForOthers(asked, personId)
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
