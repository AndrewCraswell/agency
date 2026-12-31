/**
 * The browser's own ways to tell the time and to wait. A story can replace those of the page with a fake clock, which only
 * moves when the story says so, and often it leaves the fake one in place at the end. Everything that Refracto waits for in
 * the page has to go on then, so it uses these.
 */
export interface BrowserClock {
  now(): number
  wait(ms: number): Promise<void>
  nextFrame(): Promise<void>
  /** Waits until the browser has nothing left to do, but not longer than this. */
  untilIdle(mostMs: number): Promise<void>
  /** Gives the page the browser's own timers while something runs that waits by itself, such as axe. */
  withOwnTimers<Result>(run: () => Promise<Result>): Promise<Result>
}

declare global {
  var __REFRACTO_CLOCK__: BrowserClock
}

/** Runs before any other script of the page, in every frame. The browser gets this function as text. */
export function keepBrowserClock() {
  const startTimer = window.setTimeout.bind(window)
  const stopTimer = window.clearTimeout.bind(window)
  const askForFrame = window.requestAnimationFrame.bind(window)
  const askForIdleTime = window.requestIdleCallback?.bind(window)

  globalThis.__REFRACTO_CLOCK__ = {
    now: performance.now.bind(performance),
    async wait(ms) {
      await new Promise((resolve) => startTimer(resolve, ms))
    },
    async nextFrame() {
      await new Promise((resolve) => askForFrame(resolve))
    },
    async untilIdle(mostMs) {
      if (askForIdleTime) {
        await new Promise((resolve) => askForIdleTime(resolve, { timeout: mostMs }))
      } else {
        await new Promise((resolve) => askForFrame(resolve))
      }
    },
    async withOwnTimers(run) {
      const timersOfPage = { clearTimeout: window.clearTimeout, setTimeout: window.setTimeout }
      Object.assign(window, { clearTimeout: stopTimer, setTimeout: startTimer })

      try {
        return await run()
      } finally {
        Object.assign(window, timersOfPage)
      }
    }
  }
}
