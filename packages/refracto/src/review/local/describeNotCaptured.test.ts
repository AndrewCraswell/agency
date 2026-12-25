import { expect, it } from "vite-plus/test"
import { createResult } from "../../fixtures/results.ts"
import { describeNotCaptured } from "./describeNotCaptured.ts"

const commit = "7de85d5aa0c1"

const story = (title: string, name: string, changes: Parameters<typeof createResult>[0] = {}) => {
  const storyId = `${title}--${name}`.toLowerCase()

  return createResult({ key: `${storyId}/default`, storyId, title: `Components/${title}`, name, ...changes })
}

it("groups the stories that no mode captured by component", () => {
  const partly = story("Menu", "Open", { unchangedSince: commit })

  const results = [
    story("Card", "Small", { unchangedSince: commit }),
    story("Button", "Primary", { unchangedSince: commit }),
    story("Button", "Quiet"),
    story("Card", "Large", { unchangedSince: commit }),
    partly,
    { ...partly, key: `${partly.storyId}/dark`, mode: "dark", unchangedSince: undefined }
  ]

  expect(describeNotCaptured({ results })).toEqual({
    since: "7de85d5",
    components: [
      { id: "button", name: "Button", stories: ["Primary"] },
      { id: "card", name: "Card", stories: ["Small", "Large"] }
    ]
  })
})

it("shows nothing for a run that captured everything, and no commit for one without git", () => {
  expect(describeNotCaptured({ results: [story("Card", "Small")] })).toBeNull()
  expect(describeNotCaptured({ results: [story("Card", "Small", { unchangedSince: "unknown" })] })).toMatchObject({
    since: null
  })
})
