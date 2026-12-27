import { parseAsStringLiteral, useQueryState } from "nuqs"

const PROBLEMS = {
  declined: "GitHub didn’t connect. Try again.",
  interrupted: "GitHub didn’t connect. Try again.",
  unavailable: "GitHub isn’t answering. Try again in a minute."
} as const

/** Says why someone came back from GitHub without a connection. */
export function useConnectionProblem(): string | null {
  const [problem] = useQueryState("connection", parseAsStringLiteral(["declined", "interrupted", "unavailable"]))

  return problem && PROBLEMS[problem]
}
