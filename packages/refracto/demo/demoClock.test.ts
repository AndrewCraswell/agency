import { afterEach, beforeEach, expect, it, vi } from "vitest"
import collaboration from "./collaboration.json" with { type: "json" }
import crowd from "./crowd.json" with { type: "json" }
import data from "./data.json" with { type: "json" }
import { createDemoClock } from "./demoClock.ts"

const HALF_HOUR_MS = 30 * 60 * 1000
const HALF_HOURS_IN_TWO_DAYS = 96
const demoStart = Date.parse(data.now)

beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }))
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

it.each(["UTC", "Atlantic/Azores", "America/Los_Angeles", "Asia/Kolkata"])(
  "keeps the demo's times in order at any time of day in %s",
  (timeZone) => {
    vi.stubEnv("TZ", timeZone)
    const oldestFirst = readTimes().toSorted()
    const timesOfDay = Array.from({ length: HALF_HOURS_IN_TWO_DAYS }, (_, index) => demoStart + index * HALF_HOUR_MS)

    const outOfOrder = timesOfDay.filter((now) => {
      vi.setSystemTime(now)
      const moved = [...oldestFirst.map(moveToNow), new Date(now).toISOString()]

      return moved.join() !== moved.toSorted().join()
    })

    expect(outOfOrder.map((now) => new Date(now).toISOString())).toEqual([])
  }
)

it("leaves every time alone at the demo's own time", () => {
  vi.setSystemTime(demoStart)
  const times = readTimes()

  expect(times.map(moveToNow)).toEqual(times)
})

it.each([
  ["in the middle of the day", "2026-12-24T12:00:00.000Z", "2026-12-23T21:00:00.000Z"],
  ["right after midnight", "2026-12-24T00:30:00.000Z", "2026-12-22T21:00:00.000Z"]
])("moves the evening before the demo's day %s", (_name, now, expected) => {
  vi.stubEnv("TZ", "UTC")
  vi.setSystemTime(new Date(now))

  expect(moveToNow("2026-12-21T21:00:00.000Z")).toBe(expected)
})

function moveToNow(startedAt: string): string {
  return createDemoClock(data.now).toNow({ startedAt }).startedAt
}

/** Finds every time in the demo's data, whatever its field is called. */
function readTimes(): string[] {
  const text = JSON.stringify([data, crowd, collaboration])

  return [...new Set(text.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g))]
}
