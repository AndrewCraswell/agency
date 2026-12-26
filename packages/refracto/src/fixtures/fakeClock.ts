import { sortedIndexBy } from "es-toolkit/compat"
import { onTestFinished, vi } from "vite-plus/test"

interface Timer {
  at: number
  run(): void
}

/** How often to let everything go on that waits for a promise. Reading a request's body takes more than one turn. */
const TURNS = 3

/**
 * Replaces the clock and the timers until the end of the test. Time only passes in `runUntil`, and then as fast as the
 * computer can. The fake timers of Vitest need a real timer for each step, which takes minutes for a run on a farm.
 */
export function startFakeClock() {
  const { setImmediate } = globalThis
  const { now } = Date
  const timers: Timer[] = []
  let time = Date.now()

  function startTimer(run: () => void, ms = 0): Timer {
    const timer = { at: time + Math.max(0, ms), run }
    // The next one is the last, because taking that away is quick.
    timers.splice(
      sortedIndexBy(timers, timer, ({ at }) => -at),
      0,
      timer
    )

    return timer
  }

  function stopTimer(timer: Timer | undefined) {
    const index = timer ? timers.indexOf(timer) : -1

    if (index !== -1) {
      timers.splice(index, 1)
    }
  }

  // Not a spy, because that would keep each of a million calls.
  Date.now = () => time
  vi.stubGlobal("setTimeout", startTimer)
  vi.stubGlobal("clearTimeout", stopTimer)

  onTestFinished(() => {
    vi.unstubAllGlobals()
    Date.now = now
  })

  return {
    /** Lets time pass until something is true, or nothing happens any more. */
    async runUntil(isOver: () => boolean): Promise<void> {
      for (let turn = 0; turn < TURNS; turn += 1) {
        await new Promise((resolve) => setImmediate(resolve))
      }

      while (!isOver() && timers.length > 0) {
        time = Math.max(time, timers.at(-1)!.at)

        while (timers.length > 0 && timers.at(-1)!.at <= time) {
          timers.pop()!.run()
        }

        for (let turn = 0; turn < TURNS; turn += 1) {
          await new Promise((resolve) => setImmediate(resolve))
        }
      }
    }
  }
}
