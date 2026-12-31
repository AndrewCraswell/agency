import { sumBy } from "es-toolkit"
import { takeSpread } from "./machinePlan.ts"
import type { TaskReport } from "./taskQueue.ts"

/** What a farm keeps about how pages start. Each value stands for the same share of all pages, in milliseconds. */
export interface StartMemory {
  /** The extra time spent loading the first story on each page. */
  cold?: readonly number[]
}

export function createPageStarts(last: StartMemory | null) {
  const cold: number[] = []
  /** The same for later stories. */
  const later = { count: 0, startMs: 0 }

  function beyondUsual(starts: readonly number[]): number[] {
    const usual = later.startMs / Math.max(1, later.count)

    return starts.map((ms) => Math.max(0, ms - usual))
  }

  /**
   * How much longer pages need when nothing is warm. `starting` says for how long pages have been working that haven't finished
   * their first story. In a project's first run, as long as they are the most, they show that it takes at least that long.
   */
  function whenCold(starting: readonly number[]): readonly number[] {
    const seen = beyondUsual(cold)

    if (last?.cold) {
      return worse(seen, last.cold)
    }

    return takeSpread(starting.length > seen.length ? [...seen, ...starting] : seen)
  }

  return {
    whenCold,
    /** Notes how long the code took to start for a story. */
    note(this: void, { isFirst, startMs }: TaskReport): void {
      if (startMs === undefined) {
        return
      }

      if (isFirst) {
        cold.push(startMs)
      } else {
        later.count += 1
        later.startMs += startMs
      }
    },
    /** What the next run can start from. */
    remember: (): StartMemory => ({
      cold: cold.length > 0 ? takeSpread(beyondUsual(cold)) : last?.cold
    })
  }
}

const average = (values: readonly number[]) =>
  values.length === 0 ? 0 : sumBy([...values], (value) => value) / values.length

/** What a run has seen counts once it's worse than what the farm remembers. Until then, only the quickest may have been seen. */
const worse = (seen: readonly number[], last: readonly number[]) =>
  average(seen) > average(last) ? takeSpread(seen) : last
