import type { OwnDecisions, RunAnswer, RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { setHeld, type ReviewDecision } from "./decisions.ts"
import { canReview, hasFailedAccessibility, hasNewFailure, needsReview, type ReviewPart } from "./gate.ts"

const PARTS = ["image", "violations"] as const satisfies readonly ReviewPart[]

/** What one person decided, by the key of each result. */
export type DecisionsByKey = Readonly<Record<string, OwnDecisions>>

/** Adds new decisions to those that someone has made before. The last one about each part counts. */
export function addDecisions(
  { results }: RunRecord,
  before: DecisionsByKey,
  decisions: readonly ReviewDecision[]
): DecisionsByKey {
  const byKey = new Map(Object.entries(before))

  for (const choice of decisions) {
    const result = results.find(({ key }) => key === choice.key)

    if (choice.part === "failure" || !result || !canReview(result, choice.part)) {
      continue
    }

    const own = byKey.get(choice.key) ?? {}

    byKey.set(
      choice.key,
      choice.part === "violations" && choice.decision === "accepted"
        ? { ...own, violations: "accepted", ignoreReasons: { ...own.ignoreReasons, ...choice.reasons } }
        : { ...own, [choice.part]: choice.decision }
    )
  }

  return Object.fromEntries(byKey)
}

/**
 * What nobody's answer explains, such as the decisions of a run that was reviewed before several people could. Someone who
 * reviews a run alone goes on from there.
 */
export function listUnowned({ results }: RunRecord, answers: readonly RunAnswer[]): DecisionsByKey {
  return Object.fromEntries(
    results.flatMap((result) => {
      const { key, decisions, ignoreReasons } = result

      const [image, violations] = PARTS.map((part) =>
        isSaved(result, part) || isOwned(answers, key, part) ? null : decisions[part]
      )

      if (!image && !violations) {
        return []
      }

      const own: OwnDecisions = {
        ...(image && { image }),
        ...(violations && { violations }),
        ...(violations === "accepted" && ignoreReasons && { ignoreReasons })
      }

      return [[key, own]]
    })
  )
}

/**
 * Lists what is in the baselines although nobody whose word counts approves it anymore. An answer stops counting when an
 * optional reviewer rejects something in it.
 */
export function listUnbacked(
  { results }: RunRecord,
  before: readonly RunAnswer[],
  counted: readonly RunAnswer[],
  answers: readonly RunAnswer[]
): ReviewDecision[] {
  const approves = (from: readonly RunAnswer[], key: string, part: ReviewPart) =>
    from.some(({ decisions }) => decisions[key]?.[part] === "accepted")

  const has = (from: readonly RunAnswer[], id: string) => from.some(({ personId }) => personId === id)

  const uncounted = before.filter(
    ({ isOpinion, personId }) => !has(counted, personId) && (isOpinion || has(answers, personId))
  )

  return results.flatMap((result) =>
    PARTS.flatMap((part): ReviewDecision[] => {
      const { key } = result

      const isWithdrawn =
        approves(uncounted, key, part) ||
        (approves(before, key, part) && answers.some(({ decisions }) => decisions[key]?.[part] === "rejected"))

      return isSaved(result, part) && isWithdrawn && !approves(counted, key, part)
        ? [{ key, part, decision: "rejected" }]
        : []
    })
  )
}

/**
 * Works out what a run says from what each person decided. A picture that anyone rejects is rejected, and one that someone
 * approves waits for the others. What is in the baselines stays, unless someone rejects it.
 */
export function mergeDecisions(
  { results }: RunRecord,
  before: readonly RunAnswer[],
  counted: readonly RunAnswer[]
): StoryResult[] {
  return results.map((result) => PARTS.reduce((merged, part) => mergePart(merged, part, before, counted), result))
}

function mergePart(
  result: StoryResult,
  part: ReviewPart,
  before: readonly RunAnswer[],
  counted: readonly RunAnswer[]
): StoryResult {
  const { key, heldApprovals = [] } = result
  const others = heldApprovals.filter((held) => held !== part)
  const owners = counted.flatMap(({ decisions }) => (decisions[key]?.[part] ? [decisions[key]] : []))

  if (owners.some((own) => own[part] === "rejected")) {
    return setPart(result, part, "rejected", others)
  }

  if (isSaved(result, part)) {
    return result
  }

  if (owners.length > 0) {
    const accepted = setPart(result, part, "accepted", [...others, part])

    return part === "violations"
      ? { ...accepted, ignoreReasons: Object.assign({}, ...owners.map(({ ignoreReasons }) => ignoreReasons)) }
      : accepted
  }

  // Whoever decided this has taken it back.
  return isOwned(before, key, part) ? setPart(result, part, null, others) : result
}

function setPart(
  result: StoryResult,
  part: ReviewPart,
  decision: StoryResult["decisions"][ReviewPart],
  heldApprovals: readonly ReviewPart[]
): StoryResult {
  const decided = setHeld({ ...result, decisions: { ...result.decisions, [part]: decision } }, heldApprovals)

  if (part === "image" || decision === "accepted") {
    return decided
  }

  const { ignoreReasons: _, ...withoutReasons } = decided

  return withoutReasons
}

/** The result as one person has decided about it. What others say stays open, except for what is in the baselines. */
export function viewAs(result: StoryResult, own: OwnDecisions = {}): StoryResult {
  const { decisions } = result
  const image = own.image ?? (isSaved(result, "image") ? "accepted" : null)
  const seen = { ...result, decisions: { ...decisions, image } }

  // Someone gave a reason to ignore the issues of a changed picture. That stays, because the picture is what is left to
  // decide.
  const isIgnored = decisions.violations === "accepted" && needsReview(seen, "image")
  const violations = own.violations ?? (isSaved(result, "violations") || isIgnored ? "accepted" : null)
  const viewed = { ...seen, decisions: { ...decisions, image, violations } }

  return setHeld(
    own.ignoreReasons ? { ...viewed, ignoreReasons: { ...result.ignoreReasons, ...own.ignoreReasons } } : viewed,
    PARTS.filter((part) => viewed.decisions[part] === "accepted" && !isSaved(result, part))
  )
}

/** What someone says about the whole run. Null while they haven't decided on everything. */
export function findVerdict(run: RunRecord, own: DecisionsByKey): RunAnswer["verdict"] {
  if (hasRejected(own)) {
    return "rejected"
  }

  if (!run.results.every((result) => isApproved(viewAs(result, own[result.key])))) {
    return null
  }

  return canPass(run) ? "approved" : "rejected"
}

export const hasRejected = (own: DecisionsByKey) =>
  Object.values(own).some(({ image, violations }) => image === "rejected" || violations === "rejected")

/** Marking a rejected picture as flaky takes the rejection back. Nobody has to say that again. */
export function dropExcused({ answers = [], results }: RunRecord): readonly RunAnswer[] {
  const excused = new Set(
    results.flatMap(({ key, decisions, isFlaky }) => (isFlaky && decisions.image === null ? [key] : []))
  )

  return answers.map((answer) =>
    answer.isOpinion
      ? answer
      : {
          ...answer,
          decisions: Object.fromEntries(
            Object.entries(answer.decisions).map(([key, { image, ...own }]) => [
              key,
              image === undefined || (image === "rejected" && excused.has(key)) ? own : { ...own, image }
            ])
          )
        }
  )
}

/** Whether everything in a run is approved, so that nothing holds it up anymore. */
export const isAllApproved = (run: RunRecord) => run.results.every(isApproved) && canPass(run)

const isFailing = (result: StoryResult) => hasNewFailure(result) || hasFailedAccessibility(result)

const canPass = ({ results }: RunRecord) => !results.some(isFailing)

/** Nobody can approve a story that fails. */
const isApproved = (result: StoryResult) =>
  isFailing(result) || PARTS.every((part) => !needsReview(result, part) || result.decisions[part] === "accepted")

/** Whether an approval is in the baselines. */
const isSaved = ({ decisions, heldApprovals = [] }: StoryResult, part: ReviewPart) =>
  decisions[part] === "accepted" && !heldApprovals.includes(part)

const isOwned = (answers: readonly RunAnswer[], key: string, part: ReviewPart) =>
  answers.some(({ decisions }) => decisions[key]?.[part] !== undefined)
