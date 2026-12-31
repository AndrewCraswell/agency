import { describe, expect, it } from "vite-plus/test"
import type { CaptureModes } from "../../contracts/captureMode.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import { describeModeOf, describeModes, nameMode } from "./describeMode.ts"

const viewport = { width: 390, height: 844 }

function describeAll(modes: CaptureModes) {
  return describeModes({ ...createRun([]), modes }).map(({ id, name }) => [id, name])
}

describe("a mode’s name", () => {
  it.each([
    ["light-mobile", "Light Mobile"],
    ["high_contrast-desktop", "High Contrast Desktop"],
    ["iphone-15--pro", "Iphone 15 Pro"],
    ["default", "Default"]
  ])("reads %s as “%s”", (id, name) => {
    expect(nameMode(id)).toBe(name)
  })

  it.each(["Light Mobile", "dark theme on a phone", "iPhone-15", "Phone, dark", "Écran-large", "-"])(
    "keeps “%s” as it is",
    (id) => {
      expect(nameMode(id)).toBe(id)
    }
  )

  it("shows the browser on each capture of a mode, including the story's own screen", () => {
    const run = createRun([])
    const chrome = run.environment
    const firefox = { ...chrome, id: "firefox", browser: "firefox" } as const

    const mixed = {
      ...run,
      modes: { "desktop@chrome": { viewport }, "desktop@firefox": { viewport } },
      environment: { ...chrome, browsers: [chrome, firefox] }
    }

    expect(describeModes(mixed).map(({ name }) => name)).toEqual(["Desktop (Chrome)", "Desktop (Firefox)"])
    expect(describeModeOf(mixed, { mode: "desktop@firefox", viewport })).toEqual({
      modeId: "desktop@firefox",
      modeName: "Desktop (Firefox)",
      modeSize: viewport
    })
  })

  it("tells modes with the same theme apart", () => {
    const dark = { viewport, colorScheme: "dark", globals: { theme: "dark" } } as const

    expect(describeAll({ "dark-mobile": dark, "dark-compact": dark })).toEqual([
      ["dark-mobile", "Dark Mobile"],
      ["dark-compact", "Dark Compact"]
    ])
  })
})

describe("the mode of a screenshot", () => {
  const run = { ...createRun([createResult()]), modes: { "Phone, dark": { viewport } } }

  it("has a name and a size of its own, so the name can have a comma", () => {
    expect(describeModeOf(run, { mode: "Phone, dark" })).toEqual({
      modeId: "Phone, dark",
      modeName: "Phone, dark",
      modeSize: viewport
    })
  })

  it("has the size of the story's own screen when it chose one", () => {
    const phone = { width: 320, height: 568 }

    expect(describeModeOf(run, { mode: "Phone, dark", viewport: phone })).toMatchObject({ modeSize: phone })
  })

  it("keeps its name when it is gone from the settings", () => {
    expect(describeModeOf(run, { mode: "light-tablet" })).toEqual({
      modeId: "light-tablet",
      modeName: "Light Tablet",
      modeSize: null
    })
  })
})
