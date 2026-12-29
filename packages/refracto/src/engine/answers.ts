import { omit, uniq } from "es-toolkit"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { Author, RunAnswer, RunRecord, RunReview, StoryResult } from "../contracts/runRecord.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"
import {
  applyDecisions,
  checkBranch,
  holdNewApprovals,
  holdsBackApprovals,
  releaseApprovals,
  rememberBefore,
  restoreBefore,
  reviewRun,
  takeOutRejected,
  type Checkout,
  type ReviewDecision
} from "./decisions.ts"
import { hasFailedAccessibility, hasNewFailure, needsReview } from "./gate.ts"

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
    const { answers = [] } = latest
    const mine = answers.find((answer) => answer.personId === personId)
    const others = answers.filter((answer) => answer !== mine)
    const isOptional = isOptionalFor(asked, personId)
    const isRejecting = decisions.some(({ decision }) => decision === "rejected")
    // Someone who rejects one picture has still approved the others, and doesn't have to do that again.
    const approvedKeys = listAllApproved(mine, latest, decisions)

    if (isOptional && isRejecting) {
      const opinion: RunAnswer = { ...review, personId, verdict: "rejected", isOpinion: true, approvedKeys }

      return { ...latest, answers: [...others, opinion] }
    }

    const reviewed = applyDecisions(latest, decisions).run
    const isComplete = coversAll(reviewed, approvedKeys)
    // What others approved doesn't count before this person has approved it, too.
    const isPartial = !isComplete && (isOptional || reviewed.results.some(({ heldApprovals }) => heldApprovals))
    const waits = isHeldUp(others, asked, personId) || isPartial || (isOptional && !canPass(reviewed))

    const saved = waits
      ? await holdBack(records, latest, decisions)
      : await reviewRun(records, latest, decisions, review)

    const verdict = waits ? findOwnVerdict(saved, { isRejecting, isComplete, before: mine }) : findSharedVerdict(saved)

    const next: readonly RunAnswer[] = [...others, { ...review, personId, verdict, approvedKeys }]
    const isSameReview = latest.beforeReview?.personId === personId

    return {
      ...saved,
      answers: next,
      review: waits && judge(next, asked) !== "rejected" ? null : review,
      beforeReview: { ...rememberBefore(latest, saved, isSameReview), personId }
    }
  })
}

/** Takes back what this person said. Refuses when someone else decided after them, because that builds on it. */
export async function takeAnswerBack(
  records: RecordStore,
  run: RunRecord,
  checkout: Checkout,
  { personId, asked }: Panel
): Promise<RunRecord> {
  checkBranch(run, checkout)

  return records.updateRun(run.id, async (latest) => {
    const { answers = [], beforeReview, review } = latest
    const mine = answers.find((answer) => answer.personId === personId)
    const others = answers.filter((answer) => answer !== mine)

    if (mine?.isOpinion) {
      return { ...latest, answers: others, review: judge(others, asked) === "waiting" ? null : review }
    }

    if (!mine || !beforeReview) {
      throw new DecisionRefusedError("This run has no review that you can take back.")
    }

    if (beforeReview.personId !== personId) {
      throw new DecisionRefusedError(
        `${nameOfLast(answers, beforeReview.personId)} reviewed this run last, so only they can take that review back.`
      )
    }

    return { ...(await restoreBefore(records, latest, beforeReview)), answers: others }
  })
}

/** Whether this person's answer can still be taken back. */
export function canTakeBack({ answers = [], beforeReview, isClosed }: RunRecord, personId: string): boolean {
  const mine = answers.find((answer) => answer.personId === personId)

  return !isClosed && mine !== undefined && (mine.isOpinion === true || beforeReview?.personId === personId)
}

/** What a change to the reviewers means for a run that waits. The changed list can be all that it still waited for. */
export type Settled = "approved" | "rejected" | "waiting"

export function settle(run: RunRecord, asked: readonly Asked[]): Settled {
  const { answers = [], review, results } = run

  if (review || answers.length === 0) {
    return "waiting"
  }

  const standing = judge(answers, asked)

  return standing === "approved" && !(results.every(isApproved) && canPass(run)) ? "waiting" : standing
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
    const settled = settle(latest, asked)
    const last = latest.answers?.findLast(({ verdict }) => verdict === settled)

    if (settled === "waiting" || !last) {
      return latest
    }

    const { reviewer, submittedAt, note } = last
    const ended = { ...latest, review: { reviewer, submittedAt, note } }

    // Nobody can take back what someone else has settled.
    return omit(settled === "approved" ? await releaseApprovals(records, ended) : ended, ["beforeReview"])
  })
}

const isOptionalFor = (asked: readonly Asked[], personId: string) =>
  asked.some((person) => person.personId === personId && person.isOptional)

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

/** Whether an approval of this person has to wait for someone else. */
const isHeldUp = (others: readonly RunAnswer[], asked: readonly Asked[], personId: string) =>
  listVerdicts(
    others,
    asked.filter((person) => person.personId !== personId)
  ).some((verdict) => verdict !== "approved")

async function holdBack(
  records: RecordStore,
  latest: RunRecord,
  decisions: readonly ReviewDecision[]
): Promise<RunRecord> {
  const current = await takeOutRejected(records, latest, decisions)

  return holdNewApprovals(applyDecisions(current, decisions).run, current)
}

/** What someone says while the run waits for others. What those others rejected isn't this person's word. */
function findOwnVerdict(
  run: RunRecord,
  { isRejecting, isComplete, before }: { isRejecting: boolean; isComplete: boolean; before: RunAnswer | undefined }
): RunAnswer["verdict"] {
  const stillRejects =
    before?.verdict === "rejected" && run.results.some(({ decisions }) => Object.values(decisions).includes("rejected"))

  if (isRejecting || stillRejects) {
    return "rejected"
  }

  if (!isComplete) {
    return null
  }

  return canPass(run) ? "approved" : "rejected"
}

/** What a run says when it waits for nobody else. */
function findSharedVerdict(run: RunRecord): RunAnswer["verdict"] {
  if (holdsBackApprovals(run)) {
    return "rejected"
  }

  return run.results.every(isApproved) ? "approved" : null
}

const isFailing = (result: StoryResult) => hasNewFailure(result) || hasFailedAccessibility(result)

const canPass = ({ results }: RunRecord) => !results.some(isFailing)

const isApproved = (result: StoryResult) =>
  isFailing(result) ||
  (["image", "violations"] as const).every(
    (part) => !needsReview(result, part) || result.decisions[part] === "accepted"
  )

/**
 * Whether someone approved everything themself. What is in the baselines already doesn't need them, and nobody can approve
 * a story that fails.
 */
const coversAll = ({ results }: RunRecord, approvedKeys: readonly string[]) =>
  results.every(
    (result) => isApproved(result) && (isFailing(result) || !result.heldApprovals || approvedKeys.includes(result.key))
  )

/** The results that someone has approved so far, with these decisions. */
function listAllApproved(
  before: RunAnswer | undefined,
  run: RunRecord,
  decisions: readonly ReviewDecision[]
): readonly string[] {
  const rejected = new Set(decisions.flatMap(({ key, decision }) => (decision === "rejected" ? [key] : [])))

  return uniq([...(before?.approvedKeys ?? []), ...listApproved(run, decisions)]).filter((key) => !rejected.has(key))
}

/** The results that these decisions approve. Ignoring an issue doesn't approve the picture that has it. */
const listApproved = ({ results }: RunRecord, decisions: readonly ReviewDecision[]): string[] =>
  decisions.flatMap(({ key, part, decision }) => {
    const result = results.find((candidate) => candidate.key === key)
    const isWhole = part === "image" || (part === "violations" && result && !needsReview(result, "image"))

    return decision === "accepted" && isWhole ? [key] : []
  })

function nameOfLast(answers: readonly RunAnswer[], personId: string | undefined): string {
  const last: Author | null = answers.find((answer) => answer.personId === personId)?.reviewer ?? null

  return last?.name ?? "Someone else"
}
