/** What it takes to capture a story, in this order. */
export const CAPTURE_STEPS = [
  /** Clears what the last story stored, and applies the mode. */
  "reset",
  /** Until the browser has the start of the page. */
  "open",
  /** Until Storybook has loaded, the story is there, and its test has finished. */
  "render",
  /** Until the code of Storybook and of the story is loaded, in the first capture. `render` contains it too. */
  "start",
  /** Until the page's requests end and it stops changing. */
  "settle",
  "draw",
  "screenshot",
  /** Finds where the content is, and takes the picture again without the ignored parts. */
  "measure",
  /** Checks the accessibility, or finds the result of an earlier check. */
  "check",
  "compare",
  "save",
  /** The second capture of a look that nobody has approved yet. The other steps contain it too. */
  "repeat"
] as const

export type CaptureStep = (typeof CAPTURE_STEPS)[number]

export type StepTimes = Partial<Record<CaptureStep, number>>

/** Adds up how long each step of a story takes, in milliseconds. */
export interface StepClock {
  time<Result>(this: void, step: CaptureStep, work: Promise<Result>): Promise<Result>
  /** Notes a time that the page has measured. A second capture of the same story doesn't change it. */
  note(this: void, step: CaptureStep, ms: number): void
  /** Returns the times since the last call. */
  take(this: void): StepTimes
}

export function createStepClock(): StepClock {
  let times: StepTimes = {}

  function add(step: CaptureStep, ms: number) {
    times[step] = (times[step] ?? 0) + ms
  }

  return {
    note(step, ms) {
      times[step] ??= ms
    },
    async time(step, work) {
      const startedAt = performance.now()

      try {
        return await work
      } finally {
        add(step, performance.now() - startedAt)
      }
    },
    take() {
      const taken = times
      times = {}

      return taken
    }
  }
}
