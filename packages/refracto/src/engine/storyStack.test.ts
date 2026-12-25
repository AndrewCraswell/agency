import { describe, expect, it } from "vite-plus/test"
import { findSourceLine, leaveOutStorybook, readStack } from "./storyStack.ts"

describe("reading a stack", () => {
  const stack = `Error: No (really)
    at Proxy.toBe (http://127.0.0.1:4000/assets/iframe-a.js:7:5)
    at instrumenter.invoke (<anonymous>:77:21)
    at play (http://127.0.0.1:4000/assets/My%20story.js:1:20)
    at http://127.0.0.1:4000/assets/helper.js:3:4
    at async Render.runPhase (http://127.0.0.1:4000/assets/iframe-a.js:9:6)`

  it("keeps the places in files, without the address of the server", () => {
    expect(readStack(stack)).toMatchObject([
      { name: "Proxy.toBe", file: "assets/iframe-a.js", line: 7, column: 5 },
      { name: "play", file: "assets/My story.js", line: 1, column: 20 },
      { name: "", file: "assets/helper.js", line: 3, column: 4 },
      { name: "async Render.runPhase" }
    ])
  })

  it("leaves out Storybook, unless nothing else is left", () => {
    const places = readStack(stack)

    expect(leaveOutStorybook(places).map(({ file }) => file)).toEqual(["assets/My story.js", "assets/helper.js"])
    expect(leaveOutStorybook(places.slice(3))).toHaveLength(1)
  })
})

describe("finding the line of a story's file", () => {
  const source = `import { expect } from "storybook/test"

export const Open: Story = {
  play: async ({ step }) => {
    await expect(1).toBe(1)
  }
}

export const SentTwice: Story = {
  play: async ({ step }) => {
    await expect(1).toBe(1)
    await step("Send", async () => {
      await expect(2)
        .toBe(3)
    })
    throw new Error("No")
  }
}
`

  const playFunction = `async({step:t})=>{await e(1).toBe(1),await t(\`Send\`,async()=>{await e(2).toBe(3)});throw Error(\`No\`)}`

  const built = `import"./a.js";
var a={play:async({step:t})=>{await e(1).toBe(1)}},b={play:${playFunction}};`

  const lineOf = (code: string, changes: { source?: string; built?: string | null } = {}) =>
    findSourceLine(
      { name: "play", file: "assets/story.js", line: 2, column: built.split("\n")[1]!.lastIndexOf(code) + 1 },
      {
        playFunction,
        storyId: "dialog--sent-twice",
        source: changes.source ?? source,
        readBuiltFile: async () => (changes.built === undefined ? built : changes.built)
      }
    )

  it("counts the same call in the story, not in the ones before it", async () => {
    expect(await lineOf("toBe(1)")).toBe(11)
    expect(await lineOf("toBe(3)")).toBe(14)
  })

  it("follows a step by its label, and an error by its name", async () => {
    expect(await lineOf("await t(")).toBe(12)
    expect(await lineOf("Error(")).toBe(16)
  })

  it("looks in the whole file for a test that several stories share", async () => {
    const shared = source.replace(/export const Open[^]*?\n}\n/, "").replace("export const SentTwice", "const shared")

    expect(await lineOf("toBe(3)", { source: shared })).toBe(9)
  })

  it("gives none rather than a wrong one", async () => {
    expect(await lineOf("toBe(3)", { source: source.replace("expect(2)", "expect(2).toBe(2); expect(2)") })).toBeNull()
    expect(await lineOf("toBe(3)", { built: null })).toBeNull()
    expect(await lineOf("import")).toBeNull()
  })
})
