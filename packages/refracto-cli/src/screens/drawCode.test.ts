import { CODE_LETTERS } from "@better-apps/refracto/review/terminalSignIn"
import { describe, expect, it } from "vite-plus/test"
import { drawCode } from "./drawCode.ts"

describe("drawCode", () => {
  it("draws each letter with two pixels in a character", () => {
    expect(drawCode("H-T")).toEqual(["█   █       ▀▀█▀▀", "█▄▄▄█  ▄▄▄    █", "█   █         █", "▀   ▀         ▀"])
  })

  it("knows every letter that a code can have, and no two look the same", () => {
    const drawings = Array.from(CODE_LETTERS, (letter) => drawCode(letter).join("\n"))

    expect(drawings.filter((drawing) => drawing.trim() === "")).toEqual([])
    expect(new Set(drawings).size).toBe(CODE_LETTERS.length)
  })
})
