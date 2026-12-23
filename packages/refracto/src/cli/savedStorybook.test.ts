import { writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vitest"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { forgetStorybook, saveStorybookRun, serveSavedStorybook } from "./savedStorybook.ts"

it("serves the last Storybook, and says which run it belongs to, while newer builds replace it", async () => {
  const directory = await createTemporaryFolder()
  const storybook = serveSavedStorybook(directory)
  const build = (content: string) => writeFile(path.join(directory, "index.html"), content)
  const readPage = async (url: string | undefined) => (await fetch(`${url}/`)).text()
  await build("First")

  // Nobody can tell which run this build is from, for example because the run is still busy.
  expect(await storybook.find()).toBeNull()

  await saveStorybookRun(directory, "run-1")
  const [first, sameTime] = await Promise.all([storybook.find(), storybook.find()])

  expect(first).toMatchObject({ runId: "run-1" })
  expect(sameTime).toEqual(first)
  expect(await readPage(first?.url)).toBe("First")

  await forgetStorybook(directory)
  await build("Second")

  expect(await storybook.find()).toBeNull()

  await saveStorybookRun(directory, "run-2")
  const second = await storybook.find()

  expect(second).toMatchObject({ runId: "run-2" })
  expect(await readPage(second?.url)).toBe("Second")

  await forgetStorybook(directory)
  await storybook.find()
  await expect(readPage(second?.url)).rejects.toThrow("fetch failed")
})
