import { expect, it } from "vite-plus/test"
import { createStepClock } from "./stepTimes.ts"

it("only keeps how long the first capture of a story needed to start", () => {
  const clock = createStepClock()
  clock.note("start", 3000)
  clock.note("start", 2000)

  expect(clock.take()).toEqual({ start: 3000 })

  clock.note("start", 100)

  expect(clock.take()).toEqual({ start: 100 })
})
