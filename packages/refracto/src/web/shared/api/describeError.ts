import { z } from "zod"
import { REFUSAL_REASONS, type RefusalReason } from "../../../review/reviewRefused.ts"

const answerSchema = z.object({
  status: z.number(),
  data: z.object({
    message: z.string(),
    code: z.string().optional(),
    feature: z.string().optional(),
    reason: z.enum(REFUSAL_REASONS).optional()
  })
})

export interface RequestProblem {
  /** Missing when the server didn't answer. */
  status?: number
  message: string
  /** Refracto can't do this yet, which docs/remaining-work.md lists. */
  isNotImplemented: boolean
  isMissing: boolean
  /** The server said no, and would say it again. */
  isRefused: boolean
  /** What this person lacks to review the project. */
  reason?: RefusalReason
  /** The server answered, so its message says what is wrong. */
  isAnswered: boolean
}

/** Explains why a request failed, from what RTK Query threw or kept. */
export function describeError<Input>(error: Input): RequestProblem {
  const { data: answer } = answerSchema.safeParse(error)

  return {
    status: answer?.status,
    message: answer?.data.message ?? "Refracto isn’t answering.",
    isNotImplemented: answer?.data.feature !== undefined,
    isMissing: answer?.status === 404,
    isRefused: answer?.data.reason !== undefined || answer?.data.code === "decisionRefused",
    reason: answer?.data.reason,
    isAnswered: answer !== undefined
  }
}
