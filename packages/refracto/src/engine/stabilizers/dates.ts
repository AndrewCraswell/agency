import type { Stabilizer } from "../../contracts/stabilizer.ts"

/** Every story sees the same date: noon UTC on January 1, 2026. */
export const dates: Stabilizer = {
  beforePage() {
    const startTime = Date.UTC(2026, 0, 1, 12)

    // A date that is shown never changes. A time that is measured counts up, because charts use it to see how far their
    // animation has come, and debounce helpers to see how long they have waited. Both would wait forever if it stood still.
    const RealDate = Date
    const { value: getTime } = Object.getOwnPropertyDescriptor(RealDate.prototype, "getTime") ?? {}
    const now = () => startTime + Math.floor(performance.now())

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
        const latest = now()
        // Libraries often make a copy of a date from its number before they show it.
        const isCopy = args.length === 1 && Number.isFinite(value) && value >= startTime && value <= latest

        if (args.length > 0 && !isCopy) {
          return Reflect.construct(target, args, newTarget)
        }

        const date = Reflect.construct(target, [startTime], newTarget)
        moments.set(date, isCopy ? value : latest)

        return date
      },
      get<Key extends keyof DateConstructor>(target: DateConstructor, key: Key) {
        return key === "now" ? now : target[key]
      }
    })
  }
}
