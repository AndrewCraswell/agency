import { expect, it } from "vite-plus/test"
import type { StoryResult } from "../../contracts/runRecord.ts"
import { sliceByStory } from "../../fixtures/memoryRecords.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import { gather } from "../../slicedRun.ts"
import { gatherNotCaptured } from "./describeNotCaptured.ts"

const describe = (results: readonly StoryResult[]) => gather(sliceByStory(createRun(results)), gatherNotCaptured())

const commit = "7de85d5aa0c1"

const story = (title: string, name: string, changes: Parameters<typeof createResult>[0] = {}) => {
  const storyId = `${title}--${name}`.toLowerCase()

  return createResult({ key: `${storyId}/default`, storyId, title: `Components/${title}`, name, ...changes })
}

it("groups the stories that no mode captured by component", async () => {
  const partly = story("Menu", "Open", { unchangedSince: commit })

  const results = [
    story("Card", "Small", { unchangedSince: commit }),
    story("Button", "Primary", { unchangedSince: commit }),
    story("Button", "Quiet"),
    story("Card", "Large", { unchangedSince: commit }),
    partly,
    { ...partly, key: `${partly.storyId}/dark`, mode: "dark", unchangedSince: undefined }
  ]

  expect(await describe(results)).toEqual({
    since: "7de85d5",
    components: [
      { id: "button", name: "Button", stories: ["Primary"] },
      { id: "card", name: "Card", stories: ["Small", "Large"] }
    ]
  })
})

it("shows nothing for a run that captured everything, and no commit for one without git", async () => {
  expect(await describe([story("Card", "Small")])).toBeNull()
  expect(await describe([story("Card", "Small", { unchangedSince: "unknown" })])).toMatchObject({
    since: null
  })
})

it("does not credit a single commit for pictures reused from different pushes", async () => {
  expect(
    await describe([
      story("Card", "Small", { unchangedSince: "11111111" }),
      story("Card", "Large", { unchangedSince: "22222222" })
    ])
  ).toMatchObject({ since: null })
})
