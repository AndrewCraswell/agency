import { writeFile } from "node:fs/promises"
import { Server } from "node:net"
import path from "node:path"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import type { RunStorybook } from "../review/model.ts"
import { forgetStorybook, saveStorybookRun, serveSavedStorybook } from "./savedStorybook.ts"

it("serves the last Storybook, and says which run it belongs to, while newer builds replace it", async () => {
  const directory = await createTemporaryFolder()
  const storybook = serveSavedStorybook(directory)
  const build = (content: string) => writeFile(path.join(directory, "index.html"), content)
  const readPage = async (saved: RunStorybook) => (await fetch(`${saved.state === "ready" && saved.url}/`)).text()
  await build("First")

  // Nobody can tell which run this build is from, for example because the run is still busy.
  expect(await storybook.find("run-1")).toEqual({ state: "missing" })

  await saveStorybookRun(directory, "run-1")
  const [first, sameTime] = await Promise.all([storybook.find("run-1"), storybook.find("run-1")])

  expect(sameTime).toEqual(first)
  expect(await readPage(first)).toBe("First")
  expect(await storybook.find("run-0")).toEqual({ state: "replaced" })

  await forgetStorybook(directory)
  await build("Second")

  expect(await storybook.find("run-1")).toEqual({ state: "missing" })

  await saveStorybookRun(directory, "run-2")
  const second = await storybook.find("run-2")

  expect(await readPage(second)).toBe("Second")

  await forgetStorybook(directory)
  await storybook.find("run-2")
  await expect(readPage(second)).rejects.toThrow("fetch failed")
})

it("never uses a fixed address, because the user's browser keeps the files of the last Storybook", async () => {
  const listen = vi.spyOn(Server.prototype, "listen")
  onTestFinished(() => listen.mockRestore())
  const directory = await createTemporaryFolder()
  await saveStorybookRun(directory, "run-1")
  await serveSavedStorybook(directory).find("run-1")

  expect(listen.mock.calls.map(([port]) => port)).toEqual([0])
})
