import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { type SavedStory, captureTables } from "../engine/storySelection.ts"
import { createRun } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { hashBytes } from "../hash.ts"
import { createSpool } from "../spool.ts"
import { readCaptures, writeCaptures } from "./capturesFile.ts"

it("reads large cached stories by key, and refuses an unfamiliar field even in the last one", async () => {
  const dir = await createTemporaryFolder()
  using file = createSpool()
  const stories = file.table<SavedStory>()

  const story: SavedStory = {
    image: hashBytes("image"),
    pending: { status: "new", image: hashBytes("image"), previous: null, unstable: false },
    earlier: [
      {
        origin: "base",
        image: hashBytes("before"),
        fingerprint: "previous",
        content: null,
        externalAnswers: [],
        accessibility: { status: "off" }
      }
    ],
    fingerprint: "a".repeat(90000),
    externalAnswers: [],
    content: null,
    accessibility: { status: "off" }
  }

  for (const key of ["one", "two", "three", "four"]) {
    stories.set(key, { ...story, fingerprint: story.fingerprint + key })
  }

  await writeCaptures(dir, {
    commit: "abc",
    environment: createRun([]).environment,
    settings: "settings",
    shared: "shared",
    rendererId: "browser",
    requestedFiles: new Map(),
    externalAnswers: new Map(),
    stories
  })
  using copy = createSpool()
  const restored = await readCaptures(dir, captureTables(copy))
  expect(restored?.stories.get("four")).toEqual(stories.get("four"))
  expect(restored?.stories.get("one")).toEqual(stories.get("one"))
  const pathToFile = path.join(dir, "cache", "captures.json")
  const text = await readFile(pathToFile, "utf8")
  await writeFile(pathToFile, text.replace('["four",{', '["four",{"future":true,'))
  expect(await readCaptures(dir, captureTables(copy))).toBeNull()
})
