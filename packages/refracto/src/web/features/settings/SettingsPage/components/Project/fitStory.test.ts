import { describe, expect, it } from "vite-plus/test"
import type { Picture } from "../../../../../../review/model.ts"
import { fitStory } from "./fitStory.ts"

function createPicture(overrides: Partial<Picture>): Picture {
  return { url: "story.png", width: 400, height: 200, scale: 1, background: "#ffffff", ...overrides }
}

describe("a story on a small screen", () => {
  it("fills the screen when the picture has everything that was on it, and leaves out what was below", () => {
    const picture = createPicture({ width: 1280, height: 3000, content: [40, 40, 300, 100] })

    expect(fitStory({ width: 1280, height: 800 }, picture)).toEqual({
      frame: [0, 0, 1280, 800],
      share: 100,
      coversScreen: true
    })
  })

  it.each([
    { screen: { width: 1920, height: 1080 }, share: 62 },
    { screen: { width: 390, height: 844 }, share: 100 }
  ])("has space around it when the picture has only the story, on $screen.width pixels", ({ screen, share }) => {
    expect(fitStory(screen, createPicture({}))).toEqual({ frame: [0, 0, 400, 200], share, coversScreen: false })
  })
})
