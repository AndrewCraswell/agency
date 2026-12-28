import type { MessageBarIntent } from "@fluentui/react-components"
import { describeError } from "./describeError.ts"

export interface GithubProblem {
  intent: Extract<MessageBarIntent, "error" | "info">
  message: string
  /** What someone can do about it here. Null when only other people can help. */
  help: "connect" | "retry" | null
}

const SERVER_ERROR = 500

/** Explains why something didn't work that Refracto does on GitHub with the person's own account. */
export function describeGithubProblem<Input>(error: Input): GithubProblem {
  const { status = SERVER_ERROR, message, reason, isNotImplemented } = describeError(error)

  if (isNotImplemented || reason === "cannotPush" || reason === "viewer") {
    return { intent: "info", message, help: null }
  }

  if (reason) {
    return { intent: "info", message, help: "connect" }
  }

  return {
    intent: "error",
    message: status >= SERVER_ERROR ? "GitHub isn’t answering. Try again in a minute." : message,
    help: "retry"
  }
}
