import { describe, expect, it } from "vite-plus/test"
import type { StoryResult } from "../../contracts/runRecord.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import type { Box, Picture } from "../model.ts"
import { describeProjectModes } from "./describeProjectModes.ts"

const modes = {
  desktop: { viewport: { width: 1280, height: 800 } },
  phone: { viewport: { width: 390, height: 844 } }
}

function createPicture(url: string): Picture {
  return { url, width: 100, height: 50, scale: 1, background: "#ffffff" }
}

function createStory(storyId: string, mode: keyof typeof modes, content: Box) {
  const image = `${storyId} ${mode}`

  return createResult({
    key: `${storyId}/${mode}`,
    storyId,
    mode,
    baseline: { image, violations: {} },
    outcome: {
      status: "captured",
      content,
      visual: { status: "unchanged", image, unstable: false },
      accessibility: { status: "checked", reused: false, strict: false, violations: [] }
    }
  })
}

const showPictures = async (results: readonly StoryResult[]) => {
  const described = await describeProjectModes({ ...createRun(results), modes }, async (image) =>
    image ? createPicture(image) : null
  )

  return Object.fromEntries(described.map(({ id, picture }) => [id, picture?.url ?? null]))
}

describe("the pictures of a project’s modes", () => {
  it("show the same story in every mode, and of those the one that shows the most", async () => {
    const results = [
      createStory("chart", "desktop", [0, 0, 1200, 700]),
      createStory("badge", "desktop", [0, 0, 20, 20]),
      createStory("badge", "phone", [0, 0, 20, 20]),
      createStory("table", "desktop", [0, 0, 600, 300]),
      createStory("table", "phone", [0, 0, 350, 300])
    ]

    expect(await showPictures(results)).toEqual({ desktop: "table desktop", phone: "table phone" })
  })

  it("leave out a mode that the story isn’t in", async () => {
    expect(await showPictures([createStory("chart", "desktop", [0, 0, 1200, 700])])).toMatchObject({
      desktop: "chart desktop"
    })
  })
})
