import { expect, it } from "vite-plus/test"
import { collect } from "../collect.ts"
import { groupByFile, nameComponentFile } from "./componentFiles.ts"

it("names a file after the component, for every story and mode of it", () => {
  expect(nameComponentFile("forms-button--primary/dark")).toBe("forms-button.json")
  expect(nameComponentFile("forms-button--all-sizes/default")).toBe("forms-button.json")
})

it("never gives two components names that a system takes for the same one", () => {
  const components = [
    "button",
    "Button",
    "BUTTON",
    "größe",
    "GRÖSSE",
    "a.b",
    "a b",
    "a-b",
    "../a",
    "x".repeat(65),
    "x".repeat(66),
    "con",
    // They are called the same as the files of others with a hash.
    ...["con", "Button"].map((component) => nameComponentFile(`${component}--one/default`).replace(".json", ""))
  ]

  const names = components.map((component) => nameComponentFile(`${component}--one/default`))

  expect(new Set(names.map((name) => name.normalize("NFC").toUpperCase())).size).toBe(components.length)
})

it("only uses names that Windows can open", () => {
  for (const component of [
    "con",
    "nul",
    "com1",
    "LPT9",
    "com¹",
    "a:b",
    "a/b",
    "..",
    "",
    "x".repeat(500),
    "ボタン".repeat(100)
  ]) {
    const name = nameComponentFile(`${component}--one/default`)

    expect(name).toMatch(/^[\p{Ll}\p{Lo}\p{N}_-]+\.json$/u)
    expect(name.length).toBeLessThanOrEqual(69)
    // Windows only looks at what comes before the first dot.
    expect(name).not.toMatch(/^(?:con|nul|com[\d¹]|lpt\d)\./)
  }
})

it("keeps the changes to one file together when it splits many of them", async () => {
  const list = (...names: readonly string[]) => names.map((name) => ({ key: `${name}/default`, from: null, to: null }))
  const changes = list("button--one", "button--two", "button--three", "card--one", "icon--one", "icon--two")
  const groups = await collect(groupByFile(changes, 2))

  expect(groups.map((group) => group.map(({ key }) => key.split("--")[0]))).toEqual([
    ["button", "button", "button"],
    ["card", "icon", "icon"]
  ])
  await expect(collect(groupByFile(list("button--one", "card--one", "button--two"), 1))).rejects.toThrow(
    "The changes to button.json have to come one after the other"
  )
})
