import { stripVTControlCharacters } from "node:util"
import { memoize, isString } from "es-toolkit"
import { TEST_LIMITS, type TestFailure, type TestRecord, type TestStep } from "../contracts/testRecord.ts"
import { describeStep } from "./describeStep.ts"
import type { ReadFile } from "./siteServer.ts"
import { findSkippedSteps } from "./skippedSteps.ts"
import { findSourceLine, leaveOutStorybook, readStack } from "./storyStack.ts"
import type { RecordedCall, RecordedError, RecordedTest } from "./testRecorder.ts"

export interface TestedStory {
  storyId: string
  /** The file that defines the story. `readSource` reads it. */
  file: string | null
  readSource: ReadFile
  /** Reads a file of the finished Storybook. */
  readSiteFile: ReadFile
  hasFailed: boolean
}

/** Turns the calls that a play function made into steps that a person can follow. */
export async function summarizeTest(test: RecordedTest, story: TestedStory): Promise<TestRecord> {
  const { kept, leftOut } = limitSteps([
    ...listSteps(test, story.hasFailed),
    ...(story.hasFailed ? listSkippedSteps(test) : [])
  ])

  return {
    durationMs: Math.round(test.durationMs),
    renderMs: test.renderMs === null ? null : Math.round(test.renderMs),
    steps: kept,
    ...(leftOut > 0 && { leftOut }),
    ...(story.hasFailed && !test.hasEnded && { isUnfinished: true }),
    ...(story.hasFailed && test.error && { failure: await describeFailure(test.error, test.code, story) })
  }
}

function listSteps(test: RecordedTest, hasFailed: boolean): TestStep[] {
  const calls = new Map(test.calls.map((call) => [call.id, call]))
  const children = Map.groupBy(test.calls, ({ parentId }) => parentId)
  const find = (id: string) => calls.get(id)
  const failedCallId = hasFailed ? (test.error?.callId ?? null) : null

  function findStatus({ durationMs, failedCallId: cause }: RecordedCall): TestStep["status"] {
    if (failedCallId !== null && cause === failedCallId) {
      return "failed"
    }

    if (durationMs !== null || !hasFailed) {
      return "passed"
    }

    // A test that ran out of time was still waiting for this step.
    return test.hasEnded ? "skipped" : "failed"
  }

  function describe(call: RecordedCall, depth: number): TestStep {
    // It tries the same thing until it works, so only the last check inside it says what the test waited for.
    const check = call.method === "waitFor" ? children.get(call.id)?.findLast(({ isStep }) => isStep) : undefined

    return createStep({
      name: describeStep(check ?? call, find),
      depth,
      status: findStatus(call),
      durationMs: call.durationMs === null ? null : Math.round(call.durationMs)
    })
  }

  function walk(parentId: string | null, depth: number): TestStep[] {
    return (children.get(parentId) ?? []).flatMap((call) => {
      const hasFailedHere = findStatus(call) === "failed"
      const isShown = (call.isStep && !preparesCheck(call)) || hasFailedHere
      const nested = call.method === "waitFor" ? [] : walk(call.id, isShown ? depth + 1 : depth)

      return isShown ? [describe(call, depth), ...nested] : nested
    })
  }

  return walk(null, 0)
}

function listSkippedSteps({ calls, code }: RecordedTest): TestStep[] {
  const started = calls
    .toSorted(byOrder)
    .flatMap(({ args: [name], method }) => (method === "step" && isString(name) ? [name] : []))

  return findSkippedSteps(code, started).map((step) => createStep({ ...step, status: "skipped", durationMs: null }))
}

function createStep({ depth, name, ...step }: Required<TestStep>): TestStep {
  return {
    name: shorten(name, TEST_LIMITS.name),
    ...(depth > 0 && { depth: Math.min(depth, TEST_LIMITS.depth) }),
    ...step
  }
}

/** Whether a call only makes a value for a check, such as `expect.objectContaining()`. */
function preparesCheck({ path: [owner] }: RecordedCall): boolean {
  return owner === "expect"
}

/** Orders calls by when they started. Each ID holds the position of the call and of every step it is inside of. */
function byOrder(a: RecordedCall, b: RecordedCall): number {
  return a.id.localeCompare(b.id, "en", { numeric: true })
}

/** Leaves out the first steps that passed when there are too many. What a person needs to see comes last. */
function limitSteps(steps: readonly TestStep[]) {
  const passed = steps.filter(({ status }) => status === "passed")
  const leftOut = Math.min(Math.max(steps.length - TEST_LIMITS.steps, 0), passed.length)
  const dropped = new Set(passed.slice(0, leftOut))

  return { kept: steps.filter((step) => !dropped.has(step)).slice(0, TEST_LIMITS.steps), leftOut }
}

async function describeFailure(error: RecordedError, playFunction: string, story: TestedStory): Promise<TestFailure> {
  const { readSiteFile, readSource, storyId } = story
  const places = leaveOutStorybook(readStack(error.stack))
  const readBuiltFile = memoize(async (file: string) => decode(await readSiteFile(file)))
  const source = story.file && decode(await readSource(story.file))

  const lines = await Promise.all(
    places.map((place) => findSourceLine(place, { playFunction, storyId, source, readBuiltFile }))
  )

  const stack = places.map(({ name, file, line, column }, index) => {
    const sourceLine = lines[index]
    const position = sourceLine ? `${story.file}:${sourceLine}` : `${file}:${line}:${column}`

    return shorten(name ? `at ${name} (${position})` : `at ${position}`, TEST_LIMITS.stackLine)
  })

  return {
    error: shorten(error.name, TEST_LIMITS.name),
    ...readValues(error),
    stack: stack.slice(0, TEST_LIMITS.stackLines),
    line: lines.find((line) => line !== null) ?? null
  }
}

/** Finds what a check expected. The checks for elements only say so in their message. */
function readValues({ expected, message, received }: RecordedError): Pick<TestFailure, "expected" | "received"> {
  const limit = (value: string | undefined | null) =>
    value === undefined || value === null ? null : cut(stripVTControlCharacters(value), TEST_LIMITS.value)

  if (expected !== null || received !== null) {
    return { expected: limit(expected), received: limit(received) }
  }

  const values = /^Expected.*:\n(?<expected>[^]*?)\nReceived.*:\n(?<received>[^]*?)(?:\n\n|$(?![^]))/m.exec(
    stripVTControlCharacters(message)
  )?.groups

  return { expected: limit(values?.expected?.trim()), received: limit(values?.received?.trim()) }
}

function decode(bytes: Uint8Array | null): string | null {
  return bytes && Buffer.from(bytes).toString("utf8")
}

/** Puts text on one line without the color codes of a terminal. */
function shorten(text: string, limit: number): string {
  return cut(stripVTControlCharacters(text).replaceAll(/\s+/g, " ").trim(), limit)
}

function cut(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text
}
