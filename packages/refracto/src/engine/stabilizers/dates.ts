import type { Stabilizer } from "../../contracts/stabilizer.ts"

/** Every story sees the same date: noon UTC on January 1, 2026. */
export const dates: Stabilizer = {
  beforePage() {
    const startTime = Date.UTC(2026, 0, 1, 12)

    // `new Date()` always gives the same moment, so displayed dates never change. `Date.now()` counts up from it, because
    // debounce helpers use it to measure time and would wait forever if it stood still.
    const RealDate = Date
    const now = () => startTime + Math.floor(performance.now())

    globalThis.Date = new Proxy(RealDate, {
      apply: () => new RealDate(startTime).toString(),
      construct: (target, args, newTarget) =>
        Reflect.construct(target, args.length > 0 ? args : [startTime], newTarget),
      get<Key extends keyof DateConstructor>(target: DateConstructor, key: Key) {
        return key === "now" ? now : target[key]
      }
    })
  }
}
