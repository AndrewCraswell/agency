/** What a script can act on. These names are part of what the command line promises, so they don't change. */
export type ErrorCode =
  | "commandNeeded"
  | "failed"
  | "invalidOption"
  | "namesNeeded"
  | "noRun"
  | "reasonNeeded"
  | "runNotFinished"
  | "storyNotFound"
  | "terminalNeeded"
  | "unexpectedName"
  | "unknownCommand"
  | "unknownOption"
  | "valueNeeded"

/** Wrong use, or Refracto itself failed. Codes 0 and 1 report how a run stands. */
const EXIT_FAILED = 2
const EXIT_NOT_FINISHED = 4

interface ErrorDetails {
  code: ErrorCode
  /** The command that helps, when there is one. */
  next?: string
}

/** A problem that the person or the agent can solve. */
export class CommandError extends Error {
  readonly code: ErrorCode
  readonly next: string | null

  constructor(message: string, { code, next }: ErrorDetails) {
    super(message)
    this.name = "CommandError"
    this.code = code
    this.next = next ?? null
  }
}

/** Says what to tell about anything that a command threw, and which exit code goes with it. */
export function describeError<Thrown>(thrown: Thrown) {
  const isExpected = thrown instanceof CommandError
  const code: ErrorCode = isExpected ? thrown.code : "failed"
  const message = thrown instanceof Error ? thrown.message : String(thrown)

  return {
    error: { code, message, next: isExpected ? thrown.next : null },
    exitCode: code === "runNotFinished" ? EXIT_NOT_FINISHED : EXIT_FAILED
  }
}
