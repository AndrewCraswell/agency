import { afterEach, expect, it, vi } from "vite-plus/test"
import { connectToRun } from "./machineLink.ts"

const OPTIONS = { onTasks: () => undefined, pages: () => 1 }

afterEach(() => void vi.restoreAllMocks())

it("gives up when the farm has lost the run, so that the machine ends", async () => {
  const ask = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(null, { status: 410 }))
  const run = connectToRun("http://farm.refracto", OPTIONS)

  await expect(run.waitForPreparation()).rejects.toThrow("410")
  expect(ask).toHaveBeenCalledOnce()
})

it("goes on waiting while the Storybook is being uploaded", async () => {
  const preparation = { files: "abc", settings: "{}" }

  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json(preparation))

  const run = connectToRun("http://farm.refracto", OPTIONS)

  expect(await run.waitForPreparation()).toEqual(preparation)
})

it("does a task once more right away, even while it waits for the farm", async () => {
  vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise(() => undefined))
  const run = connectToRun("http://farm.refracto", OPTIONS)
  const next = run.next()
  run.retry({ id: 3, text: "button" })

  expect(await next).toEqual({ id: 3, text: "button" })
})
