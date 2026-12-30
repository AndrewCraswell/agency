import { expect, it } from "vite-plus/test"
import { nameComponentFile } from "./componentFiles.ts"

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
