import { describe, expect, it } from "vite-plus/test"
import { layOut } from "./Stage.utils.ts"

const stage = { width: 900, height: 700 }

describe("laying out two pictures", () => {
  it("puts tall pictures side by side and wide ones above each other", () => {
    expect(layOut(stage, { width: 300, height: 600 }, "side", false).isStacked).toBe(false)
    expect(layOut(stage, { width: 1200, height: 200 }, "side", false).isStacked).toBe(true)
  })

  it("never makes a small picture more than three times as large", () => {
    expect(layOut(stage, { width: 20, height: 20 }, "one", false).fit).toBe(3)
  })

  it("fits the width of a long page, and starts at its first change", () => {
    const page = { width: 1000, height: 20_000 }
    const atTop = layOut(stage, page, "side", false)
    const atChange = layOut(stage, page, "side", false, [100, 10_000, 200, 40])

    expect(atTop.isStacked).toBe(false)
    expect(atTop.fit).toBeGreaterThan(0.35)
    // The sheet is placed by its middle, so moving it down by half of what doesn't fit shows its top.
    expect(atTop.center.y - (page.height * atTop.fit) / 2 + atTop.startY).toBeCloseTo(60)
    expect(atChange.startY).toBeCloseTo(-20 * atChange.fit)
  })

  describe("with a note below the picture", () => {
    const picture = { width: 488, height: 218 }
    /** Where the space for pictures ends, above the bar. */
    const end = stage.height - 92

    const withNote = (noteHeight: number, size = picture) => {
      const layout = layOut(stage, size, "one", false, undefined, noteHeight)
      const shown = size.height * layout.fit

      return { ...layout, pictureTop: layout.center.y - shown / 2, pictureEnd: layout.center.y + shown / 2 }
    }

    it("keeps both together, and starts the picture at the top", () => {
      const { note, pictureTop, pictureEnd } = withNote(200)

      expect(pictureTop).toBeCloseTo(60)
      expect(note.top - pictureEnd).toBeCloseTo(24)
      expect(note.mostHeight).toBeGreaterThanOrEqual(200)
    })

    it.each([40, 200, 5000])("ends a note of %i pixels above the bar", (noteHeight) => {
      const { note, fit } = withNote(noteHeight)

      expect(note.top + note.mostHeight).toBeCloseTo(end)
      expect(fit).toBeGreaterThan(0.9)
    })

    it("leaves half of the space to a long page", () => {
      const { note, startY, center, fit } = withNote(5000, { width: 1000, height: 20_000 })

      expect(note.mostHeight).toBeCloseTo((end - 60) / 2)
      expect(center.y - (20_000 * fit) / 2 + startY).toBeCloseTo(60)
    })
  })

  it("moves the picture up when the bar needs two rows", () => {
    const picture = { width: 400, height: 900 }
    const phone = { width: 360, height: 520 }
    const short = layOut(phone, picture, "one", false)
    const tall = layOut(phone, picture, "one", true)

    expect(tall.center.y).toBeLessThan(short.center.y)
    expect(tall.fit).toBeLessThan(short.fit)
  })
})
