import { describe, expect, it } from "vite-plus/test"
import { enterDigits, readTyped, removeDigit } from "./code.ts"

describe("enterDigits", () => {
  it("adds a digit and goes to the next box", () => {
    expect(enterDigits("41", 2, "8")).toEqual({ code: "418", next: 3 })
  })

  it("replaces the digit in a box", () => {
    expect(enterDigits("418203", 1, "9")).toEqual({ code: "498203", next: 2 })
  })

  it("takes a whole code with spaces in any box", () => {
    expect(enterDigits("41", 2, " 418 203 ")).toEqual({ code: "418203", next: 5 })
  })

  it("leaves no gap when someone types into a later box", () => {
    expect(enterDigits("4", 4, "1")).toEqual({ code: "41", next: 2 })
  })

  it("ignores everything that isn’t a digit", () => {
    expect(enterDigits("41", 2, "x")).toEqual({ code: "41", next: 2 })
  })

  it("stays in the last box", () => {
    expect(enterDigits("41820", 5, "3")).toEqual({ code: "418203", next: 5 })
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

describe("removeDigit", () => {
  it("empties a box and stays there", () => {
    expect(removeDigit("418", 2)).toEqual({ code: "41", next: 2 })
  })

  it("removes the digit before an empty box", () => {
    expect(removeDigit("418", 3)).toEqual({ code: "41", next: 2 })
  })

  it("does nothing without digits", () => {
    expect(removeDigit("", 0)).toEqual({ code: "", next: 0 })
  })
})
