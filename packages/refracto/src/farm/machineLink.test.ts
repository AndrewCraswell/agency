import { afterEach, expect, it, vi } from "vite-plus/test"
import { connectToRun } from "./machineLink.ts"

afterEach(() => void vi.restoreAllMocks())

it("gives up when the farm has lost the run, so that the machine ends", async () => {
  const ask = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(null, { status: 410 }))
  const run = connectToRun("http://farm.refracto", { onTasks: () => undefined, pages: () => 1 })

  await expect(run.waitForPreparation()).rejects.toThrow("410")
  expect(ask).toHaveBeenCalledOnce()
})

it("goes on waiting while the Storybook is being built", async () => {
  const preparation = { files: "abc", settings: "{}" }

  vi.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json(preparation))

  const run = connectToRun("http://farm.refracto", { onTasks: () => undefined, pages: () => 1 })

  expect(await run.waitForPreparation()).toEqual(preparation)
})
