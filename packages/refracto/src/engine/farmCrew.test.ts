import { expect, it, vi } from "vite-plus/test"
import type { FarmSession } from "../contracts/captureFarm.ts"
import { createFakeStorybook } from "../fixtures/fakeStorybook.ts"
import { openFarmCrew } from "./farmCrew.ts"

it("says what the farm has only once the farm has it, so that other work doesn't hold that up", async () => {
  const events: string[] = []
  const ready = Promise.withResolvers<string>()

  const arrive = async (what: string) => {
    await new Promise((resolve) => setTimeout(resolve, 20))
    events.push(`The farm has the ${what}.`)
  }

  const farm: FarmSession = {
    machines: 1,
    waitForMachine: () => {
      events.push("Waits for a browser.")

      return ready.promise
    },
    prepare({ files }) {
      expect(files.byteLength).toBeGreaterThan(0)
      ready.resolve(JSON.stringify({ environment: {}, rendererId: "a machine", workers: 1 }))

      return arrive("storybook")
    },
    async share() {
      await arrive("stories")

      return {
        async *[Symbol.asyncIterator]() {
          events.push("Waits for answers.")
          yield* []
        }
      }
    },
    close: async () => undefined
  }

  const buildDir = await createFakeStorybook({ button: "" })

  const crew = await openFarmCrew(async () => farm, {
    captures: [],
    buildDir,
    projectDir: buildDir,
    modes: { default: { viewport: { width: 400, height: 300 } } },
    accessibility: false,
    stabilizers: {},
    timeoutMs: 1000,
    onSent: (what) => events.push(`Says ${what}.`)
  })

  await crew.capture([], {
    rest: null,
    traces: new Map(),
    findBaseline: () => {
      throw new Error("No stories")
    },
    onResult: () => undefined
  })

  expect(events).toEqual([
    "The farm has the storybook.",
    "Says storybook.",
    "Waits for a browser.",
    "The farm has the stories.",
    "Says stories.",
    "Waits for answers."
  ])
})

it("opens no machines for a broken package and closes the session if the upload fails", async () => {
  const buildDir = await createFakeStorybook({ button: "" })

  const options = {
    captures: [],
    buildDir,
    projectDir: buildDir,
    modes: { default: { viewport: { width: 400, height: 300 } } },
    accessibility: false,
    stabilizers: {},
    timeoutMs: 1000
  }

  const close = vi.fn<FarmSession["close"]>(async () => undefined)

  const open = vi.fn<() => Promise<FarmSession>>(async () => ({
    machines: 1,
    waitForMachine: async () => "{}",
    prepare: async () => {
      throw new Error("Upload failed")
    },
    share: async () => {
      throw new Error("Unexpected work")
    },
    close
  }))

  await expect(openFarmCrew(open, { ...options, buildDir: `${buildDir}/missing` })).rejects.toThrow("ENOENT")
  expect(open).not.toHaveBeenCalled()
  await expect(openFarmCrew(open, options)).rejects.toThrow("Upload failed")
  expect(close).toHaveBeenCalledOnce()
})
