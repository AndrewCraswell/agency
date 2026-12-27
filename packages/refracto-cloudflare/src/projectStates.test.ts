import { beforeEach, describe, expect, it, vi } from "vite-plus/test"
import type { SavedState } from "./database/schema.ts"
import { correctState, type StateStore } from "./projectStates.ts"

const stateAt = (startedAt: string): SavedState => ({
  newestRun: { outcome: "approved", startedAt },
  pictures: [],
  storyCount: 1,
  waiting: null,
  runs: startedAt
})

/** Lets every promise that is ready go on. */
const settle = () => new Promise((resolve) => setTimeout(resolve))

let files: SavedState
let saved: SavedState | null
let states: StateStore

beforeEach(() => {
  files = stateAt("1")
  saved = null
  states = {
    find: async () => saved,
    async save(state) {
      saved = state
    }
  }
})

const readFiles = async () => files

it("saves the state of the files, and then leaves it alone", async () => {
  const save = vi.spyOn(states, "save")
  await correctState(states, readFiles)
  await correctState(states, readFiles)

  expect(saved).toEqual(files)
  expect(save).toHaveBeenCalledOnce()
})

it("ends with the newest state when the one who read first saves last", async () => {
  const slow = Promise.withResolvers<void>()
  const inTime: StateStore = { ...states }

  states.save = async (state) => {
    if (state.newestRun?.startedAt === "1") {
      await slow.promise
    }

    await inTime.save(state)
  }

  const first = correctState(states, readFiles)
  await settle()
  files = stateAt("2")
  await correctState(states, readFiles)
  slow.resolve()
  await first

  expect(saved).toEqual(stateAt("2"))
})

describe("when it can't be saved", () => {
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => undefined))

  it("only says so in the log", async () => {
    states.save = async () => Promise.reject(new Error("The database is away."))

    await expect(correctState(states, readFiles)).resolves.toBeUndefined()
    expect(console.error).toHaveBeenCalledOnce()
  })

  it("gives up on files that never stop changing", async () => {
    let count = 0

    await correctState(states, async () => stateAt(String((count += 1))))

    expect(console.error).toHaveBeenCalledOnce()
    expect(count).toBe(5)
  })
})
