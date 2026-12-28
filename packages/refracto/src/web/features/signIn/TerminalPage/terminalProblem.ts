import { z } from "zod"
import { TERMINAL_PROBLEMS, type TerminalProblem } from "../../../../review/terminalSignIn.ts"

const problemSchema = z.object({
  data: z.object({ reason: z.enum(TERMINAL_PROBLEMS) }),
  waitSeconds: z.number().default(0)
})

export interface FoundProblem {
  /** Null when it isn't about the code, such as when nobody answers. */
  reason: TerminalProblem | null
  /** Only after too many tries. */
  waitSeconds: number
}

/** Why a code didn't work, from what RTK Query threw or kept. */
export function findProblem<Input>(error: Input): FoundProblem {
  const { data } = problemSchema.safeParse(error)

  return { reason: data?.data.reason ?? null, waitSeconds: data?.waitSeconds ?? 0 }
}
