import type { RecordedFailure } from "../contracts/baselines.ts"
import type { StoryResult } from "../contracts/runRecord.ts"

/** Longer than any error that someone wrote, but short enough when an error prints a whole page. */
const LONGEST_MESSAGE = 2000

/** The parts of an error that can differ each time the same thing goes wrong, and what is recorded for them. */
const VARYING_PARTS: readonly (readonly [part: RegExp, recorded: string])[] = [
  // Terminal colors.
  // oxlint-disable-next-line no-control-regex
  [/\u001B\[[\d;]*m/g, ""],
  // Testing Library ends an error about an element with a copy of the page.
  [/\n\s*(?:Here are the \w+ (?:roles|elements):|Ignored nodes:)[\s\S]*/, ""],
  // The lines of a stack.
  [/\n\s+at .+/g, ""],
  // Class names that a build generates from the styles.
  [/\bclass="[^"]*"/g, 'class="…"'],
  // The port of the server that the stories come from, and the hash that Vite adds to a file name.
  [/\b(127\.0\.0\.1|localhost):\d+/g, "$1:…"],
  [/(\/assets\/[^\s?#:]*?)-[\w-]{8}(?=\.\w+)/g, "$1-…"],
  [/\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/gi, "…"],
  // IDs from React's `useId`.
  [/:r[\da-z]+:|«r[\da-z]+»|_r_[\da-z]+_/g, "…"],
  [/\b\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)?/g, "…"],
  [/\b\d{1,2}:\d\d:\d\d(?:\.\d+)?(?:\s?[AP]M\b)?/gi, "…"],
  // Milliseconds since 1970.
  [/\b1\d{12}\b/g, "…"],
  [/\b\d+(?:\.\d+)?\s?(ms|milliseconds?|s|secs?|seconds?)\b/g, "… $1"],
  [/\s+/g, " "]
]

/** Describes a failure for the baselines, so that people can read it there and later runs can recognize it. */
export function toRecordedFailure({ reason, message }: RecordedFailure): RecordedFailure {
  const lasting = VARYING_PARTS.reduce((text, [part, recorded]) => text.replace(part, recorded), message)

  return { reason, message: lasting.trim().slice(0, LONGEST_MESSAGE) }
}

/** Whether a story fails the way that was recorded. Both sides are simplified, in case an older version recorded it. */
export function isSameFailure(recorded: RecordedFailure, failure: RecordedFailure): boolean {
  const [before, now] = [recorded, failure].map(toRecordedFailure)

  return before?.reason === now?.reason && before?.message === now?.message
}

/**
 * Whether the baselines don't say how the story fails now, or still say that it fails when it no longer does. A flaky
 * story fails now and then, so nobody has to record it.
 */
export function isRecordOutdated({ baseline, isFlaky, outcome }: StoryResult): boolean {
  const recorded = baseline?.failure

  if (outcome.status !== "failed") {
    return recorded !== undefined
  }

  return !isFlaky && (!recorded || !isSameFailure(recorded, outcome))
}
