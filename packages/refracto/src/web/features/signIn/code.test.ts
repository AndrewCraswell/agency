import { describe, expect, it } from "vite-plus/test"
import { EMAIL_CODE, enterText, readTyped, removeFrom, TERMINAL_CODE } from "./code.ts"

describe("enterText", () => {
  it("adds a digit and goes to the next box", () => {
    expect(enterText(EMAIL_CODE, "41", 2, "8")).toEqual({ code: "418", next: 3 })
  })

  it("replaces the digit in a box", () => {
    expect(enterText(EMAIL_CODE, "418203", 1, "9")).toEqual({ code: "498203", next: 2 })
  })

  it("takes a whole code with spaces in any box", () => {
    expect(enterText(EMAIL_CODE, "41", 2, " 418 203 ")).toEqual({ code: "418203", next: 5 })
  })

  it("leaves no gap when someone types into a later box", () => {
    expect(enterText(EMAIL_CODE, "4", 4, "1")).toEqual({ code: "41", next: 2 })
  })

  it("ignores everything that isn’t a digit", () => {
    expect(enterText(EMAIL_CODE, "41", 2, "x")).toEqual({ code: "41", next: 2 })
  })

  it("stays in the last box", () => {
    expect(enterText(EMAIL_CODE, "41820", 5, "3")).toEqual({ code: "418203", next: 5 })
  })

  it("takes a terminal's code in small letters and with its hyphen", () => {
    expect(enterText(TERMINAL_CODE, "", 0, "wdjb-mjht")).toEqual({ code: "WDJBMJHT", next: 7 })
  })

  it("ignores letters that no terminal shows", () => {
    expect(enterText(TERMINAL_CODE, "WD", 2, "a")).toEqual({ code: "WD", next: 2 })
  })
})

describe("readTyped", () => {
  it("leaves out the digit that was there before, on either side", () => {
    expect(readTyped("94", "9")).toBe("4")
    expect(readTyped("49", "9")).toBe("4")
    expect(readTyped("99", "9")).toBe("9")
  })

  it("keeps everything that goes into an empty box", () => {
    expect(readTyped("41", "")).toBe("41")
    expect(readTyped("418 203", "")).toBe("418 203")
  })
})

describe("removeFrom", () => {
  it("empties a box and stays there", () => {
    expect(removeFrom("418", 2)).toEqual({ code: "41", next: 2 })
  })

  it("removes the digit before an empty box", () => {
    expect(removeFrom("418", 3)).toEqual({ code: "41", next: 2 })
  })

  it("does nothing without digits", () => {
    expect(removeFrom("", 0)).toEqual({ code: "", next: 0 })
  })
})
