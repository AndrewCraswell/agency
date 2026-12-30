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
    "x".repeat(66)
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
    "a:b",
    "a/b",
    "..",
    "",
    "x".repeat(500),
    "ボタン".repeat(100)
  ]) {
    const name = nameComponentFile(`${component}--one/default`)

    expect(name).toMatch(/^[\p{Ll}\p{Lo}\d_-]*(?:\.[0-9a-f]{10})?\.json$/u)
    expect(name.length).toBeLessThanOrEqual(69)
    expect(name).not.toMatch(/^(?:con|nul|com\d|lpt\d)\.json$/)
  }
})
