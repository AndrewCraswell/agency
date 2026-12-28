import { describe, expect, it } from "vite-plus/test"
import { readAddress } from "./readAddress.ts"

describe("readAddress", () => {
  it.each([
    [undefined, "https://app.refracto.dev"],
    ["refracto.contoso.com", "https://refracto.contoso.com"],
    ["https://refracto.contoso.com/projects?a=1", "https://refracto.contoso.com"],
    ["http://localhost:8787", "http://localhost:8787"]
  ])("reads %s", (typed, address) => {
    expect(readAddress(typed)).toBe(address)
  })

  it.each(["http://refracto.contoso.com", "ftp://refracto.contoso.com", "https://"])(
    "refuses %s, where others could read the token",
    (typed) => {
      expect(() => readAddress(typed)).toThrow("needs an address that starts with https://")
    }
  )
})
