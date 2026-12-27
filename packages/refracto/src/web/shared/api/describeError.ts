import { z } from "zod"

const answerSchema = z.object({
  status: z.number(),
  data: z.object({ message: z.string(), feature: z.string().optional() })
})

export interface RequestProblem {
  /** Missing when the server didn't answer. */
  status?: number
  message: string
  /** Refracto can't do this yet, which docs/remaining-work.md lists. */
  isNotImplemented: boolean
  isMissing: boolean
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
    isAnswered: answer !== undefined
  }
}
