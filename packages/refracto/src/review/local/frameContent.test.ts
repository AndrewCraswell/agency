import { describe, expect, it } from "vitest"
import type { Box } from "../model.ts"
import { frameContent } from "./frameContent.ts"

const page = { width: 1280, height: 800 }

describe("picking the part of a screenshot to show", () => {
  it("shows a component with a little space around it", () => {
    expect(frameContent([100, 200, 400, 300], [], page)).toEqual([76, 176, 448, 348])
  })

  it("keeps everything that changed in view, even outside the component", () => {
    const [left, top, width, height] = frameContent([100, 100, 300, 200], [[700, 500, 50, 40]], page) as Box

    expect(left).toBeLessThanOrEqual(100)
    expect(top).toBeLessThanOrEqual(100)
    expect(left + width).toBeGreaterThanOrEqual(750)
    expect(top + height).toBeGreaterThanOrEqual(540)
  })

  it("stays on the page when the component is in a corner", () => {
    expect(frameContent([0, 0, 90, 32], [], page)).toEqual([0, 0, 200, 112])
    expect(frameContent([1190, 768, 90, 32], [], page)).toEqual([1080, 688, 200, 112])
  })

  it("gives a wide, low component some height", () => {
    const [, , width, height] = frameContent([0, 300, 900, 20], [], page) as Box

    expect(width / height).toBeLessThanOrEqual(3.01)
  })

  it("shows the whole page when the story fills it, or draws nothing", () => {
    expect(frameContent([0, 0, 1280, 800], [], page)).toBeUndefined()
    expect(frameContent([10, 10, 1200, 740], [], page)).toBeUndefined()
    expect(frameContent(null, [], page)).toBeUndefined()
  })
})
