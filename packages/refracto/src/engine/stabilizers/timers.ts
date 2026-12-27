import type { Stabilizer } from "../../contracts/stabilizer.ts"
import type { BrowserClock } from "../browserClock.ts"

declare global {
  /** The short timers that haven't ended yet, and how long Refracto has waited for some. */
  var __REFRACTO_TIMERS__: { running: Set<number>; waitedMs: number } | undefined
}

/**
 * Waits for the story's short timers, such as the delay before a tooltip opens. The page has nothing to show for them until
 * they end, so it would seem to be still.
 */
export const timers: Stabilizer = {
  beforePage() {
    const longestMs = 1000
    const running = new Set<number>()
    const start = window.setTimeout.bind(window)
    const stop = window.clearTimeout.bind(window)
    globalThis.__REFRACTO_TIMERS__ = { running, waitedMs: 0 }

    /** Storybook starts timers of its own while it loads. They would hold up every story. */
    const hasStory = () => globalThis.__STORYBOOK_PREVIEW__?.currentRender?.story !== undefined

    function startTimer(callback: TimerHandler, delayMs = 0, ...args: unknown[]): number {
      if (!(callback instanceof Function) || delayMs > longestMs || !hasStory()) {
        return start(callback, delayMs, ...args)
      }

      const id = start(() => {
        running.delete(id)
        callback.apply(window, args)
      }, delayMs)

      running.add(id)

      return id
    }

    Reflect.set(globalThis, "setTimeout", startTimer)

    globalThis.clearTimeout = (id) => {
      running.delete(Number(id))
      stop(id)
    }

    globalThis.clearInterval = globalThis.clearTimeout
  },
  async whenFinished() {
    const timers = globalThis.__REFRACTO_TIMERS__
    const clock: BrowserClock = globalThis.__REFRACTO_CLOCK__

    if (!timers) {
      return
    }

    // For all rounds together, because some pages start the next timer whenever one ends.
    const limitMs = 2000
    const startedAt = clock.now() - timers.waitedMs

    while (timers.running.size > 0 && timers.waitedMs < limitMs) {
      await clock.nextFrame()
      timers.waitedMs = clock.now() - startedAt
    }
  }
}
