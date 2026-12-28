import { describe, expect, it } from "vite-plus/test"
import { createDemoFirstPictures } from "../../../../../demo/demoFirstPictures.ts"
import type { Change } from "../../../../review/model.ts"
import { describeBroken, describeCause, showsFirstPictures } from "./FirstPicturesPage.utils.ts"

const run = createDemoFirstPictures().load()
const [dialog, menu] = run.changes.filter(({ failure }) => failure !== null)

/** A story that loaded, and whose test failed then. */
function createTestFailure(): Change {
  const change = run.changes[0]!

  return {
    ...change,
    shots: change.shots.map((shot) => ({
      ...shot,
      hasFailed: true,
      test: { hasFailed: true, message: { title: "The interaction test failed", details: "" }, details: null }
    }))
  }
}

describe("a run that shows the first pictures", () => {
  it("is one where someone can still approve something", () => {
    expect(showsFirstPictures(run)).toBe(true)
    expect(showsFirstPictures({ ...run, isFirst: false })).toBe(false)
    expect(showsFirstPictures({ ...run, outcome: "replaced" })).toBe(false)
    expect(showsFirstPictures({ ...run, changes: [dialog!, menu!] })).toBe(false)
  })
})

describe("the stories that didn’t load", () => {
  it("are named while they fit", () => {
    expect(describeBroken([dialog!])).toBe("One story didn’t load: Dialog, With video.")
    expect(describeBroken([dialog!, menu!])).toBe("Two stories didn’t load: Dialog, With video and Menu, Async items.")
    expect(describeBroken([dialog!, menu!, menu!])).toBe("3 stories didn’t load.")
  })

  it("aren’t all called that when only a test failed", () => {
    const failed = createTestFailure()

    expect(describeBroken([dialog!, menu!, failed])).toBe("3 stories need a fix.")
    expect(describeBroken([failed])).toMatch(/^One story needs a fix: /)
  })

  it("say in one line what went wrong", () => {
    expect(describeCause(menu!)).toBe("Error: items is not iterable")
    expect(describeCause(createTestFailure())).toBe("The interaction test failed")
  })
})
