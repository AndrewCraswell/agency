import { expect, it, vi } from "vite-plus/test"
import { ListedByKey, relist, streamJson } from "./streamJson.ts"

const list = <Item>(...items: readonly Item[]) =>
  relist(async function* () {
    yield* items
  })

const listByKey = (...entries: readonly (readonly [string, readonly number[]])[]) => new ListedByKey(list(...entries))

it("writes what the whole answer would be, however deep a list is in it", async () => {
  const answer = {
    id: "run-1",
    title: undefined,
    changes: list({ id: "card", shots: list(1, 2) }, { id: "icon", shots: list() }),
    run: { results: list("a", "b"), sizes: listByKey(["one", [1, 2]], ["two", [3, 4]]) },
    mine: listByKey(),
    nobody: null,
    notes: ["“Quoted”\n"]
  }

  const response = await streamJson(answer)

  expect(response.headers.get("content-type")).toBe("application/json")
  expect(await response.json()).toEqual({
    id: "run-1",
    changes: [
      { id: "card", shots: [1, 2] },
      { id: "icon", shots: [] }
    ],
    run: { results: ["a", "b"], sizes: { one: [1, 2], two: [3, 4] } },
    mine: {},
    nobody: null,
    notes: ["“Quoted”\n"]
  })
})

it("answers with a list on its own, also when it’s in memory", async () => {
  expect(await (await streamJson(list(1, 2, 3))).json()).toEqual([1, 2, 3])
  expect(await (await streamJson([1, 2, 3])).json()).toEqual([1, 2, 3])
})

it("fails before it answers when something goes wrong at the start", async () => {
  const broken = relist(async function* () {
    yield 1
    throw new Error("The storage isn’t answering.")
  })

  await expect(streamJson(broken)).rejects.toThrow("The storage isn’t answering.")
})

it("reads no more than someone takes, and stops when they leave", async () => {
  const read = vi.fn<(index: number) => string>((index) => `${index}`.padStart(1000, "0"))
  const close = vi.fn<() => void>()

  const items = relist(async function* () {
    try {
      for (let index = 0; index < 100_000; index += 1) {
        yield read(index)
      }
    } finally {
      close()
    }
  })

  const reader = (await streamJson(items)).body!.getReader()
  await reader.read()
  await reader.cancel()

  expect(read.mock.calls.length).toBeLessThan(1000)
  expect(close).toHaveBeenCalledTimes(1)
})
