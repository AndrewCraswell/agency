import { describe, expect, it } from "vite-plus/test"
import { findPage, formatCountdown } from "./SignInPage.utils.ts"

const ORIGIN = "https://refracto.example.com"

describe("findPage", () => {
  it("keeps a page of this website with everything behind it", () => {
    const page = "/projects/a1/runs/1042?comments=open#t3"

    expect(findPage(page, ORIGIN)).toBe(ORIGIN + page)
  })

  it.each([`${ORIGIN}//evil.example.com`, "/.//evil.example.com", String.raw`${ORIGIN}/\evil.example.com`])(
    "stays on this website with %s",
    (page) => {
      // What the browser makes of it, when it opens it from any page.
      expect(new URL(findPage(page, ORIGIN), `${ORIGIN}/sign-in`).origin).toBe(ORIGIN)
    }
  )

  it.each([
    "https://evil.example.com/runs",
    "//evil.example.com",
    String.raw`/\evil.example.com`,
    "javascript:alert(1)",
    "https://"
  ])("doesn’t lead to %s", (page) => {
    expect(findPage(page, ORIGIN)).toBe(`${ORIGIN}/`)
  })
})

describe("formatCountdown", () => {
  it.each([
    [60, "1:00"],
    [42, "0:42"],
    [5, "0:05"]
  ])("shows %i seconds as %s", (seconds, text) => {
    expect(formatCountdown(seconds)).toBe(text)
  })
})
