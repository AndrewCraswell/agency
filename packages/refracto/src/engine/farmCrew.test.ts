import { expect, it } from "vite-plus/test"
import type { FarmSession } from "../contracts/captureFarm.ts"
import { createFakeStorybook } from "../fixtures/fakeStorybook.ts"
import { openFarmCrew } from "./farmCrew.ts"

it("says what the farm has only once the farm has it, so that other work doesn't hold that up", async () => {
  const events: string[] = []

  const arrive = async (what: string) => {
    await new Promise((resolve) => setTimeout(resolve, 20))
    events.push(`The farm has the ${what}.`)
  }

  const farm: FarmSession = {
    machines: 1,
    waitForMachine: async () => JSON.stringify({ environment: {}, rendererId: "a machine", workers: 1 }),
    prepare: () => arrive("storybook"),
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

  const crew = await openFarmCrew(farm, {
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
    "The farm has the stories.",
    "Says stories.",
    "Waits for answers."
  ])
})
