import type { RunAnswer, StoryResult, UnownedApprovals } from "./contracts/runRecord.ts"

/** The parts of a result that people decide about. */
const PARTS = ["image", "violations"] as const

export type DecidedPart = (typeof PARTS)[number]

type Answered = Pick<RunAnswer, "decisions">

/** What is in the baselines although nobody's answer approves it. It stays, whatever the others say later. */
export function listUnownedApprovals(
  { results }: { results: readonly StoryResult[] },
  answers: readonly Answered[]
): UnownedApprovals {
  return Object.fromEntries(
    results.flatMap((result) => {
      const parts = PARTS.filter((part) => isSaved(result, part) && !isApprovedBy(answers, result.key, part))

      return parts.length > 0 ? [[result.key, parts]] : []
    })
  )
}

/** Whether an approval is in the baselines. */
export const isSaved = ({ decisions, heldApprovals = [] }: StoryResult, part: DecidedPart) =>
  decisions[part] === "accepted" && !heldApprovals.includes(part)

export const isApprovedBy = (answers: readonly Answered[], key: string, part: DecidedPart) =>
  answers.some(({ decisions }) => decisions[key]?.[part] === "accepted")
