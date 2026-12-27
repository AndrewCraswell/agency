import { expect, it } from "vite-plus/test"
import { createFakeStorybook, createFakeViteStorybook } from "../../fixtures/fakeStorybook.ts"
import { editFiles, readReason, THREE_STORIES } from "../../fixtures/fingerprints.ts"

it("says so when it doesn't recognize the files at all", async () => {
  expect(await readReason(createFakeStorybook(THREE_STORIES))).toBe(
    "Refracto doesn’t recognize the finished files of this Storybook"
  )
})

it("gives a reason instead of an error when it can't read a file", async () => {
  const buildDir = await editFiles(await createFakeViteStorybook(THREE_STORIES), /^index\.json$/, (index) =>
    index.slice(1)
  )

  expect(await readReason(buildDir)).toMatch(/^reading the finished files failed \(.*JSON.*\)$/)
})
