/** The most that a run keeps of one test. Anyone can open a pull request, so a longer one is refused when it's saved. */
export const TEST_LIMITS = {
  steps: 200,
  /** How deep a step can be inside other steps. */
  depth: 20,
  /** How long the name of a step or an error can be. */
  name: 200,
  /** How long the expected and the received value can be. */
  value: 2000,
  stackLines: 10,
  stackLine: 300
} as const

/** What a story's play function did, step by step. */
export interface TestRecord {
  /** From the start of the test until its last step. */
  durationMs: number
  /** How long the story took to render, or null when it's unknown. */
  renderMs: number | null
  /** In the order they ran. A step inside another one comes right after it. */
  steps: readonly TestStep[]
  /** How many steps passed before the first one here, when there were too many to keep. */
  leftOut?: number
  /** Set when the test was still running as the story failed. Its steps can all have passed. */
  isUnfinished?: true
  /** Set when the test ended with an error. One that ran out of time has none. */
  failure?: TestFailure
}

export interface TestStep {
  name: string
  /** How many steps it is inside of. Left out for none. */
  depth?: number
  /** A skipped step never ran, because the test failed before it. */
  status: "passed" | "failed" | "skipped"
  /** Null when the step didn't finish. */
  durationMs: number | null
}

/** Why a test failed, besides the message that the result already has. */
export interface TestFailure {
  /** The kind of error, such as `AssertionError`. */
  error: string
  expected: string | null
  received: string | null
  /** Where the error comes from, the innermost place first. */
  stack: readonly string[]
  /** The line of the story's file, or null when it's unknown. */
  line: number | null
}
