import { runInNewContext } from "node:vm"
import { describe, expect, it } from "vite-plus/test"
import { identifySettings } from "./captureSettings.ts"
import { prepareStabilizers, writeFunction, type PageStabilizers } from "./pageStabilizers.ts"
import { listStabilizers } from "./stabilizers/list.ts"

describe("writeFunction", () => {
  const { method, asyncMethod } = {
    method(this: void) {
      return "called"
    },
    async asyncMethod(this: void) {
      return "called"
    }
  }

  it.each([
    ["an arrow function", () => "called"],
    [
      "a function",
      function named() {
        return "called"
      }
    ],
    ["a method", method],
    ["an async method", asyncMethod]
  ])("writes %s as code that can be called", async (_name, run) => {
    expect(await runInNewContext(`(${writeFunction(run)})()`)).toBe("called")
  })

  it("refuses a function without code of its own", () => {
    expect(writeFunction(method.bind(undefined))).toBeNull()
  })
})

describe("prepareStabilizers", () => {
  const off = () => prepareStabilizers({ animations: false, textCursor: false })

  it("asks Playwright only for what the stabilizers in use need", () => {
    expect(prepareStabilizers({}).screenshot).toEqual({ animations: "disabled", caret: "hide" })
    expect(off().screenshot).toEqual({})
  })

  it("names a stabilizer only while it runs, also when it fails", async () => {
    const builtInOff = Object.fromEntries(Object.keys(listStabilizers()).map((name): [string, false] => [name, false]))

    const { script } = prepareStabilizers({
      ...builtInOff,
      clock: {
        whenFinished: () => Promise.reject(new Error("No clock")),
        beforePicture: () => new Promise(() => undefined)
      }
    })

    interface TestPage {
      __REFRACTO_STABILIZERS__?: PageStabilizers
    }

    const page: TestPage = {}
    runInNewContext(script, page)
    const stabilizers = page.__REFRACTO_STABILIZERS__!

    await expect(stabilizers.run("whenFinished")).rejects.toThrow(`The stabilizer "clock" failed: No clock`)
    expect(stabilizers.current()).toBeNull()

    void stabilizers.run("beforePicture")
    expect(stabilizers.current()).toBe("clock")
  })
})

it("tells two lists of stabilizers apart, and recognizes the same one", async () => {
  const identify = (stabilizers: Parameters<typeof prepareStabilizers>[0]) =>
    identifySettings({ accessibility: true, stabilizers, timeoutMs: 30_000 })

  const hide = { beforePicture: () => document.querySelector("time")?.remove() }
  const hideMore = { beforePicture: () => document.querySelector("time, .ad")?.remove() }

  const lists = [
    {},
    { fonts: false },
    { textCursor: false },
    { hide },
    { hide: hideMore },
    { other: hide },
    { hide, more: hideMore },
    { more: hideMore, hide }
  ] as const

  expect(new Set(await Promise.all(lists.map(identify))).size).toBe(lists.length)
  expect(await identify({ hide: { ...hide } })).toBe(await identify({ hide }))
})
