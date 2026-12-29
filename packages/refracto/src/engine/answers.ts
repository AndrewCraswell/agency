import { isEqual, omit } from "es-toolkit"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { Author, RunAnswer, RunRecord, RunReview } from "../contracts/runRecord.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"
import {
  applyDecisions,
  approveResults,
  checkBranch,
  holdsBackApprovals,
  rememberBefore,
  restoreBefore,
  takeOutRejected,
  type Checkout,
  type ReviewDecision
} from "./decisions.ts"
import {
  addDecisions,
  dropExcused,
  findVerdict,
  hasRejected,
  isAllApproved,
  listUnbacked,
  listUnowned,
  mergeDecisions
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
    const before = dropExcused(latest)
    const mine = before.find((answer) => answer.personId === personId)
    const others = before.filter((answer) => answer !== mine)
    const isOptional = isOptionalFor(asked, personId)
    const isAlone = decidesAlone(others, asked, personId)
    const known = { ...(isAlone && listUnowned(latest, before)), ...mine?.decisions }
    const own = addDecisions(latest, known, decisions)
    const isOpinion = isOptional && hasRejected(own)
    const answers = [...others, { ...review, personId, verdict: null, decisions: own }]

    const current = isOpinion
      ? await takeOutUnbacked(records, latest, before, answers, asked)
      : await takeOutRejected(records, latest, decisions)

    const next = judgeRun(current, before, answers, asked)

    // An opinion holds nothing up, so the run goes on as it is.
    if (isOpinion && isEqual(next.run.results, latest.results)) {
      return { ...latest, answers: next.run.answers }
    }

    const failures = decisions.filter(({ part }) => part === "failure")
    const reviewed = { ...applyDecisions(next.run, failures).run, review }
    // Without anyone else, each approval counts right away, also while other pictures are still open.
    const counts = next.settled === "approved" || (isAlone && !isOpinion && !holdsBackApprovals(reviewed))
    const saved = counts ? await approveAs(records, { ...current, review }, reviewed) : reviewed
    const isSameReview = latest.beforeReview?.personId === personId
    const answer = isSameReview ? latest.beforeReview?.answer : mine

    return {
      ...saved,
      answers: counts && isAlone ? judgeRun(saved, answers, answers, asked).run.answers : next.run.answers,
      review: counts || (isAlone && !isOpinion) || next.settled === "rejected" ? review : null,
      beforeReview: isOpinion
        ? latest.beforeReview
        : { ...rememberBefore(latest, saved, isSameReview), personId, ...(answer && { answer }) }
    }
  })
}

/** Takes back what this person said last. Refuses when someone else decided after them, because that builds on it. */
export async function takeAnswerBack(
  records: RecordStore,
  run: RunRecord,
  checkout: Checkout,
  { personId, asked }: Panel
): Promise<RunRecord> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    const before = dropExcused(latest)
    const mine = before.find((answer) => answer.personId === personId)
    const others = before.filter((answer) => answer !== mine)

    if (mine?.isOpinion && latest.beforeReview?.personId !== personId) {
      const left = await takeOutUnbacked(records, latest, before, others, asked)

      return left === latest
        ? { ...latest, answers: others }
        : { ...judgeRun(left, before, others, asked).run, review: null }
    }

    const last = checkLast(latest, mine)
    const earlier = await restoreBefore(records, latest, last)
    // They can have answered before someone else did, and that still counts.
    const answers = last.answer ? [...others, last.answer] : others
    const restored = await takeOutUnbacked(records, earlier, before, answers, asked)
    const next = judgeRun(restored, before, answers, asked)

    // Someone can have reviewed the run before several people could.
    return answers.length === 0 ? next.run : endWait(records, restored, next)
  })
}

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

/** Whether this person's answer can still be taken back. */
export function canTakeBack({ answers = [], beforeReview, isClosed }: RunRecord, personId: string): boolean {
  const mine = answers.find((answer) => answer.personId === personId)

  return !isClosed && mine !== undefined && (mine.isOpinion === true || beforeReview?.personId === personId)
}

/** Whether a run that waits is over with these reviewers. A changed list can be all that it still waited for. */
export function settle(run: RunRecord, asked: readonly Asked[]): Settled {
  const answers = dropExcused(run)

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

    const answers = dropExcused(latest)

    // Nobody can take back what someone else has settled.
    return omit(await endWait(records, latest, judgeRun(latest, answers, answers, asked)), ["beforeReview"])
  })
}

/**
 * An optional reviewer can reject what they were the only one to approve. That holds nobody up, but it no longer counts as
 * approved either.
 */
function takeOutUnbacked(
  records: RecordStore,
  run: RunRecord,
  before: readonly RunAnswer[],
  answers: readonly RunAnswer[],
  asked: readonly Asked[]
): Promise<RunRecord> {
  return takeOutRejected(records, run, listUnbacked(run, before, countAnswers(answers, asked), answers))
}

interface JudgedRun {
  /** What everyone's decisions make of it. Nothing of that is in the baselines yet. */
  run: RunRecord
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

  // What one person decides can be all that is missing for another one, such as the reason to ignore an issue.
  const judged = answers.map((answer): RunAnswer => ({
    ...omit(answer, ["isOpinion"]),
    verdict: findVerdict(merged, answer.decisions),
    ...(!counted.includes(answer) && { isOpinion: true })
  }))

  const settled = judge(judged, asked)

  return {
    run: { ...merged, answers: judged },
    settled: settled === "approved" && !isAllApproved(merged) ? "waiting" : settled
  }
}

/** Saves a judged run without a new answer. `current` is the run that it was made from. */
async function endWait(records: RecordStore, current: RunRecord, { run, settled }: JudgedRun): Promise<RunRecord> {
  const last = run.answers?.findLast(({ verdict }) => verdict === settled)

  if (!last) {
    return { ...run, review: null }
  }

  const { reviewer, submittedAt, note } = last
  const ended = { ...run, review: { reviewer, submittedAt, note } }

  return settled === "approved" ? { ...(await approveAs(records, current, ended)), review: ended.review } : ended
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
  return asked.every(({ isOptional }) => isOptional)
    ? !counted.some(({ decisions }) => hasRejected(decisions))
    : !isOptionalFor(asked, personId) && counted.length === 0 && !waitsForOthers(asked, personId)
}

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

  return answers.some(({ verdict }) => verdict === "approved") ? "approved" : "waiting"
}

function nameOfLast(answers: readonly RunAnswer[], personId: string | undefined): string {
  const last: Author | null = answers.find((answer) => answer.personId === personId)?.reviewer ?? null

  return last?.name ?? "Someone else"
}
