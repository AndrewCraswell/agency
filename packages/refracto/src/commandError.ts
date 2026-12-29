/** What a script can act on. These names are part of what the command line promises, so they don't change. */
export type ErrorCode =
  | "branchNotFound"
  | "cannotPush"
  | "codeExpired"
  | "choiceNeeded"
  | "confirmationNeeded"
  | "commandNeeded"
  | "commentNotFound"
  | "connectionExpired"
  | "dashboardNotAnswering"
  | "decisionRefused"
  | "failed"
  | "folderNeeded"
  | "installFailed"
  | "invalidOption"
  | "invitationEnded"
  | "namesNeeded"
  | "nodeModulesNeeded"
  | "notAllowed"
  | "notConnected"
  | "notificationNotFound"
  | "notStarted"
  | "noRun"
  | "projectNeeded"
  | "personNotFound"
  | "projectNotFound"
  | "componentNotFound"
  | "reasonNeeded"
  | "repositoryNeeded"
  | "runClosed"
  | "runNotFinished"
  | "runReplaced"
  | "settingsUnreadable"
  | "signInCanceled"
  | "connectionCanceled"
  | "signInNeeded"
  | "storybookNeeded"
  | "storyNotFound"
  | "teamNotFound"
  | "terminalNeeded"
  | "tooManyTries"
  | "unexpectedName"
  | "unknownCommand"
  | "unknownOption"
  | "valueNeeded"
  | "versionMismatch"

/** Wrong use, or Refracto itself failed. Codes 0 and 1 report how a run stands. */
const EXIT_FAILED = 2
const EXIT_NO_ACCESS = 3
const EXIT_NOT_FINISHED = 4

const EXIT_CODES: Partial<Record<ErrorCode, number>> = {
  cannotPush: EXIT_NO_ACCESS,
  codeExpired: EXIT_NO_ACCESS,
  connectionExpired: EXIT_NO_ACCESS,
  notAllowed: EXIT_NO_ACCESS,
  notConnected: EXIT_NO_ACCESS,
  runNotFinished: EXIT_NOT_FINISHED,
  signInCanceled: EXIT_NO_ACCESS,
  connectionCanceled: EXIT_NO_ACCESS,
  signInNeeded: EXIT_NO_ACCESS
}

export interface ErrorDetails {
  code: ErrorCode
  /** The command that helps, when there is one. */
  next?: string
  /** What that command is good for, in a few words. */
  nextReason?: string
}

/**
 * A problem that the person or the agent can solve. The command line and the project's Refracto each have this class, so
 * only its name shows that an error is one.
 */
export class CommandError extends Error {
  readonly code: ErrorCode
  readonly next: string | null
  readonly nextReason: string | null

  constructor(message: string, { code, next, nextReason }: ErrorDetails) {
    super(message)
    this.name = "CommandError"
    this.code = code
    this.next = next ?? null
    this.nextReason = nextReason ?? null
  }
}

/** Says what to tell about anything that a command threw, and which exit code goes with it. */
export function describeError<Thrown>(thrown: Thrown) {
  const isExpected = isCommandError(thrown)
  const code = findCode(thrown)
  const message = thrown instanceof Error ? thrown.message : String(thrown)

  return {
    error: { code, message, next: isExpected ? thrown.next : null },
    /** Only for people. A script knows what it wants. */
    nextReason: isExpected ? thrown.nextReason : null,
    exitCode: EXIT_CODES[code] ?? EXIT_FAILED
  }
}

function findCode<Thrown>(thrown: Thrown): ErrorCode {
  if (isCommandError(thrown)) {
    return thrown.code
  }

  return thrown instanceof Error && thrown.name === "DecisionRefusedError" ? "decisionRefused" : "failed"
}

function isCommandError<Thrown>(thrown: Thrown): thrown is Thrown & CommandError {
  return thrown instanceof Error && thrown.name === "CommandError"
}
