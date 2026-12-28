import { describe, expect, it } from "vite-plus/test"
import { chooseFormat, hasSymbols, parseAnswers } from "./readTerminal.ts"

const nothing = parseAnswers("")

it("reads what a terminal says about itself", () => {
  const kitty = "\u001B_Gi=31;OK\u001B\\\u001B]11;rgb:ffff/ffff/ffff\u001B\\\u001B[6;40;20t\u001B[?62;c"
  const windowsTerminal = "\u001B]11;rgb:0c0c/0c0c/0c0c\u001B\\\u001B[6;20;10t\u001B[?61;4;6;7c"

  expect(parseAnswers(kitty)).toEqual({
    hasKitty: true,
    hasSixel: false,
    background: "light",
    character: { width: 20, height: 40 }
  })
  expect(parseAnswers(windowsTerminal)).toMatchObject({ hasKitty: false, hasSixel: true, background: "dark" })
})

it("knows a light background from short colors, too", () => {
  expect(parseAnswers("\u001B]11;rgb:f/f/e\u0007").background).toBe("light")
})

it("assumes nothing when a terminal doesn't answer", () => {
  expect(nothing).toEqual({
    hasKitty: false,
    hasSixel: false,
    background: null,
    character: { width: 10, height: 20 }
  })
  // The 4 has to stand alone.
  expect(parseAnswers("\u001B[?64;14;44c").hasSixel).toBe(false)
})

describe("the way to draw pictures", () => {
  const sixel = { ...nothing, hasSixel: true }

  it.each([
    ["Kitty pictures before Sixel", { ...sixel, hasKitty: true }, {}, "linux", "kitty"],
    ["Sixel", sixel, {}, "win32", "sixel"],
    ["blocks without either", nothing, {}, "darwin", "blocks"],
    ["blocks in VS Code, which can't be believed", sixel, { TERM_PROGRAM: "vscode" }, "linux", "blocks"],
    ["blocks in the window of Git Bash", sixel, { TERM_PROGRAM: "mintty" }, "win32", "blocks"]
  ])("is %s", (_name, answers, env, platform, expected) => {
    expect(chooseFormat(answers, env, platform)).toBe(expected)
  })
})

it("uses letters for signs only in the consoles without them", () => {
  expect(hasSymbols({ WT_SESSION: "1" }, "win32")).toBe(true)
  expect(hasSymbols({}, "win32")).toBe(false)
  expect(hasSymbols({ TERM: "linux" }, "linux")).toBe(false)
  expect(hasSymbols({ TERM: "xterm-256color" }, "linux")).toBe(true)
})
