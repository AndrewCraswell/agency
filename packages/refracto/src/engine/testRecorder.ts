/*
 * Playwright sends `recordTest` to the browser as text. It can't use anything from outside its own body, except types.
 */

import type { BrowserClock } from "./browserClock.ts"

/** A value that a test gave to a call, as Storybook writes it down. */
export type RecordedValue = string | number | boolean | null | undefined | RecordedObject

export interface RecordedObject {
  /** The value is what an earlier call returned. */
  __callId__?: string
  __element__?: { localName: string; innerText?: string }
  __function__?: { name: string }
  __regexp__?: { source: string; flags: string }
  /** An option of a query, such as the name of a button. */
  name?: RecordedValue
}

export interface RecordedCall {
  id: string
  /** The step that made this call, or null for the play function itself. */
  parentId: string | null
  method: string
  /** What the method belongs to: a name such as `userEvent`, or what an earlier call returned. */
  path: readonly (string | { __callId__: string })[]
  args: readonly RecordedValue[]
  /** Storybook shows it as a step. The others only prepare one, such as finding a button to click. */
  isStep: boolean
  /** Null while it's still running. */
  durationMs: number | null
  /** The call that caused the error which ended this one. */
  failedCallId: string | null
}

export interface RecordedError {
  /** The call that threw it, or null when the error comes from outside every call. */
  callId: string | null
  name: string
  message: string
  stack: string
  expected: string | null
  received: string | null
}

export interface RecordedTest {
  renderMs: number | null
  durationMs: number
  /** False when the test was still running. */
  hasEnded: boolean
  calls: readonly RecordedCall[]
  error: RecordedError | null
  /** The code of the play function in the finished Storybook. */
  code: string
}

interface CallError {
  name?: string
  message?: string
  stack?: string
  callId?: string
  expected?: unknown
  actual?: unknown
}

/** What Storybook sends about a call when it starts to wait, and again when it ends. */
interface InstrumentedCall {
  id: string
  ancestors?: readonly string[]
  method: string
  path: RecordedCall["path"]
  args: readonly RecordedValue[]
  interceptable: boolean
  status: "active" | "done" | "error" | "waiting"
  exception?: CallError
}

/** The part of Storybook that wraps the functions a play function calls. */
interface Instrumenter {
  getState(storyId: string): { renderPhase?: string }
  invoke(
    ...parameters: [callback: unknown, object: unknown, call: { id: string }, options: unknown]
  ): void | Promise<void>
  update(call: InstrumentedCall): void
}

interface EventChannel {
  on(event: string, listener: (payload: never) => void): void
}

export interface TestRecorder {
  listen(channel: EventChannel): void
  /** Returns null when no test has started. */
  read(): RecordedTest | null
}

declare global {
  var __REFRACTO_TEST__: TestRecorder | undefined
  var __STORYBOOK_ADDON_INTERACTIONS_INSTRUMENTER__: Instrumenter | undefined
}

/**
 * Runs before any of the page's own scripts. Writes down every call that a play function makes. Outside its own window,
 * Storybook only reports them when the address has `instrument=true`.
 */
export function recordTest() {
  if (window.top !== window || !location.search.includes("instrument=true")) {
    return
  }

  // Storybook's own functions can take up the ten places that a browser keeps, and the story's line comes after them.
  Error.stackTraceLimit = 30

  const clock: BrowserClock = globalThis.__REFRACTO_CLOCK__
  const mostArgs = 2
  const mostText = 200
  const startTimes = new Map<string, number>()
  const calls = new Map<string, RecordedCall & { exception?: CallError }>()
  let renderStart: number | null = null
  let renderMs: number | null = null
  let start: number | null = null
  let end: number | null = null
  let thrown: CallError | undefined

  function isText(value: RecordedValue): value is string {
    return value?.constructor === String
  }

  function shorten(value: RecordedValue): RecordedValue {
    if (isText(value)) {
      return value.slice(0, mostText)
    }

    if (!(value instanceof Object)) {
      return value
    }

    const { __callId__, __element__, __function__, __regexp__, name } = value

    return {
      __callId__,
      __element__: __element__ && {
        localName: __element__.localName,
        innerText: __element__.innerText?.slice(0, mostText)
      },
      __function__,
      __regexp__,
      name: isText(name) || (name instanceof Object && name?.__regexp__) ? shorten(name) : undefined
    }
  }

  function record({ id, ancestors, method, path, args, interceptable, status, exception }: InstrumentedCall) {
    if (start === null) {
      return
    }

    const now = clock.now()
    const startTime = startTimes.get(id) ?? now
    startTimes.set(id, startTime)

    // A forgotten `await` can start a call after the test.
    if (end !== null && startTime > end) {
      return
    }

    calls.set(id, {
      id,
      parentId: ancestors?.at(-1) ?? null,
      method,
      path,
      args: calls.get(id)?.args ?? args.slice(0, mostArgs).map(shorten),
      isStep: interceptable,
      durationMs: status === "active" ? null : now - startTime,
      failedCallId: exception?.callId ?? null,
      exception
    })
  }

  /** `getState` and `invoke` keep doing what they did. `update` only prepares what Storybook's own panel shows. */
  function adopt(instrumenter: Instrumenter) {
    const getState = instrumenter.getState.bind(instrumenter)
    const invoke = instrumenter.invoke.bind(instrumenter)

    // It sorts every earlier call again for each new one, which takes 15 seconds for 400 steps.
    instrumenter.update = record

    instrumenter.invoke = (callback, object, call, options) => {
      startTimes.set(call.id, clock.now())

      return invoke(callback, object, call, options)
    }

    // For a moment after the test, Storybook would make every call throw. A story that forgets an `await` would then stop
    // halfway, and look different from the same story without a recorder.
    instrumenter.getState = (storyId) => {
      const state = getState(storyId)

      return state.renderPhase === "played" ? { ...state, renderPhase: "completing" } : state
    }
  }

  function enterPhase(phase: string) {
    const now = clock.now()

    if (phase === "rendering") {
      renderStart = now
    } else if (phase === "playing") {
      // From here on, Storybook counts the calls from zero again.
      calls.clear()
      startTimes.clear()
      renderMs = renderStart === null ? null : now - renderStart
      start = now
    } else if (phase === "played" || phase === "errored") {
      end ??= now
    }
  }

  const toText = <Value>(value: Value) =>
    value?.constructor === String || value?.constructor === Number || value?.constructor === Boolean
      ? String(value)
      : null

  function readError(): RecordedError | null {
    if (!thrown) {
      return null
    }

    const { name = "Error", message = "", stack = "" } = thrown
    const failed = [...calls.values()].findLast(({ exception }) => exception !== undefined && exception.stack === stack)
    const callId = failed?.failedCallId ?? null
    // The call that threw the error knows more about it than the steps around it.
    const cause = (callId === null ? undefined : calls.get(callId)?.exception) ?? failed?.exception ?? thrown

    return { callId, name, message, stack, expected: toText(cause.expected), received: toText(cause.actual) }
  }

  let instrumenter: Instrumenter | undefined
  Object.defineProperty(globalThis, "__STORYBOOK_ADDON_INTERACTIONS_INSTRUMENTER__", {
    configurable: true,
    get: () => instrumenter,
    set(value: Instrumenter) {
      instrumenter = value
      adopt(value)
    }
  })

  globalThis.__REFRACTO_TEST__ = {
    listen(channel) {
      channel.on("storyRenderPhaseChanged", ({ newPhase }: { newPhase: string }) => enterPhase(newPhase))
      // Only a Storybook that doesn't let `record` replace its own `update` sends this.
      channel.on("storybook/instrumenter/call", record)
      channel.on("playFunctionThrewException", (error: CallError) => (thrown ??= error))
      channel.on("unhandledErrorsWhilePlaying", ([error]: CallError[]) => (thrown ??= error))
    },
    read() {
      if (start === null) {
        return null
      }

      return {
        renderMs,
        durationMs: (end ?? clock.now()) - start,
        hasEnded: end !== null,
        calls: [...calls.values()].map(({ exception: _exception, ...call }) => call),
        error: readError(),
        code: globalThis.__STORYBOOK_PREVIEW__?.currentRender?.story?.playFunction?.toString() ?? ""
      }
    }
  }
}
