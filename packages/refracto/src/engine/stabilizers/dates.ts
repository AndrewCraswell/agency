import type { Stabilizer } from "../../contracts/stabilizer.ts"

/** Every story sees the same date: noon UTC on January 1, 2026. */
export const dates: Stabilizer = {
  beforePage() {
    const startTime = Date.UTC(2026, 0, 1, 12)

    // A date that is shown never changes. A time that is measured counts up, because charts use it to see how far their
    // animation has come, and debounce helpers to see how long they have waited. Both would wait forever if it stood still.
    const RealDate = Date
    const { value: getTime } = Object.getOwnPropertyDescriptor(RealDate.prototype, "getTime") ?? {}

    // Libraries that make up names and numbers often start from the time at which their code loads, and components from the
    // time at which they are drawn. So the clock stands still until the story is there. An iframe doesn't say when that is,
    // so its clock runs from the start.
    const refracto = globalThis.__REFRACTO__
    let startedAt = refracto ? null : 0

    // Code that waits for the time to pass while it loads would wait forever. Large Storybooks look at the clock about a
    // thousand times while they load, and a loop does so far more often. One that pauses in between needs longer.
    const mostLooks = 10_000
    const mostMs = 10_000
    let looks = 0

    function startClock() {
      startedAt ??= performance.now()
    }

    // A story can load something before it is drawn, and wait for the time to pass meanwhile, as debounce helpers do.
    const mostMsUntilDrawn = 1000
    void refracto?.drawn.then(startClock)
    void refracto?.started.then(() => globalThis.__REFRACTO_CLOCK__.wait(mostMsUntilDrawn)).then(startClock)

    function measureTime(): number {
      looks += 1

      if (looks > mostLooks || performance.now() > mostMs) {
        startClock()
      }

      return startedAt === null ? 0 : Math.floor(performance.now() - startedAt)
    }

    /** Every number the page got from this clock. */
    const readings = new Set<number>()

    function now(): number {
      const time = startTime + measureTime()
      // Dates that a story supplies itself are nearly always whole seconds, so the clock never shows one.
      const reading = time % 1000 === 0 ? time + 1 : time
      readings.add(reading)

      return reading
    }

    /** When each date that stands for the current moment was created. */
    const moments = new WeakMap<Date, number>()

    function readTime(this: Date): number {
      const time: number = getTime.call(this)

      // A date that was changed since then stands for another moment.
      return time === startTime ? (moments.get(this) ?? time) : time
    }

    RealDate.prototype.getTime = readTime
    RealDate.prototype.valueOf = readTime

    globalThis.Date = new Proxy(RealDate, {
      apply: () => new RealDate(startTime).toString(),
      construct(target, args, newTarget) {
        const [value] = args
        // Libraries often make a copy of a date from its number before they show it. A date that the story supplies itself
        // stays as it is.
        const isCopy = args.length === 1 && readings.has(value)

        if (args.length > 0 && !isCopy) {
          return Reflect.construct(target, args, newTarget)
        }

        const date = Reflect.construct(target, [startTime], newTarget)
        moments.set(date, isCopy ? value : now())

        return date
      },
      get<Key extends keyof DateConstructor>(target: DateConstructor, key: Key) {
        return key === "now" ? now : target[key]
      }
    })
  }
}
