import { describe, expect, it } from "vite-plus/test"
import {
  allowManualStart,
  hasManualStart,
  joinLines,
  updateWorkflow,
  writeWorkflow,
  type WorkflowOptions
} from "./writeWorkflow.ts"

const OPTIONS: WorkflowOptions = {
  folder: "packages/design-system",
  mainBranch: "main",
  dashboardUrl: "https://refracto.example",
  captureOn: "refracto",
  existing: null
}

const marked = (options: Partial<WorkflowOptions>) =>
  writeWorkflow({ ...OPTIONS, ...options }).flatMap(({ text, isMarked }) => (isMarked ? [text] : []))

const write = (options: Partial<WorkflowOptions> = {}) => joinLines(writeWorkflow({ ...OPTIONS, ...options }))

it("writes the whole file, and marks the line that depends on the machines", () => {
  expect(write()).toBe(`name: Refracto

on:
  pull_request:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  design-system:
    permissions:
      contents: read
      actions: read
      id-token: write
    uses: betterapps-hq/refracto-action/.github/workflows/review.yml@v0
    with:
      folder: packages/design-system
      dashboard: https://refracto.example
      capture-on: refracto
`)
  expect(marked({})).toEqual(["      capture-on: refracto"])
  expect(marked({ captureOn: null })).toEqual([])
})

it("leaves out the folder of a Storybook at the top, and calls its job after Refracto", () => {
  const file = write({ folder: "" })

  expect(file).toContain("\n  refracto:\n")
  expect(file).not.toContain("folder:")
})

it.each([
  ["packages/@contoso ui", "contoso-ui", 'folder: "packages/@contoso ui"'],
  ["apps/2024-site", "site", "folder: apps/2024-site"],
  ["apps/ünique", "nique", 'folder: "apps/ünique"']
])("names the job of “%s” so that GitHub takes it, and quotes the folder where needed", (folder, job, line) => {
  const file = write({ folder })

  expect(file).toContain(`\n  ${job}:\n`)
  expect(file).toContain(line)
})

it.each(["#main", "2024", "1.0", "1e3", "true", "Null", "on", ".5"])(
  "quotes the main branch %s, because YAML would read it as something else",
  (mainBranch) => {
    expect(write({ mainBranch })).toContain(`branches: ["${mainBranch}"]`)
  }
)

it("keeps a folder with the name of a YAML word a text, and gives its job another name", () => {
  expect(write({ folder: "null" })).toContain("\n  null-storybook:\n")
  expect(write({ folder: "null" })).toContain('folder: "null"\n')
})

it.each(["folder", "mainBranch", "dashboardUrl", "captureOn"] as const)(
  "never lets the %s add lines or a comment to the file",
  (option) => {
    for (const value of ["https://a.example/\n  other:\n    runs-on: self-hosted", "a\r\nb", "a #b", "a: b", 'a"b']) {
      const file = write({ [option]: value })

      expect(file.split(/[\r\n]/)).toHaveLength(write().split("\n").length)
      expect(file).toContain(JSON.stringify(value))
    }
  }
)

it("adds a job after the last one, and gives it a name of its own", () => {
  const existing = write({ folder: "old/design-system" })
  const file = write({ existing })

  expect(file.startsWith(existing)).toBe(true)
  expect(file.slice(existing.length)).toMatch(/^\n {2}design-system-2:\n/)
  expect(marked({ existing })).toEqual(file.slice(existing.length).trimEnd().split("\n").slice(1))
})

it.each(['"web"', "'web'", "web "])("sees that the job %s has the name already", (name) => {
  const existing = `jobs:\n  ${name}:\n    runs-on: ubuntu-latest\n`

  expect(write({ existing, folder: "apps/web" })).toContain("\n  web-2:\n")
})

it("follows the indentation of the file, and stays in front of the section after the jobs", () => {
  const existing =
    "on: push\r\njobs:\r\n    web:\r\n        runs-on: ubuntu-latest\r\n\r\n# Shared\r\nenv:\r\n    CI: 1\r\n"

  expect(write({ existing, folder: "apps/web", captureOn: null })).toBe(`on: push
jobs:
    web:
        runs-on: ubuntu-latest

    web-2:
        permissions:
            contents: read
            actions: read
            id-token: write
        uses: betterapps-hq/refracto-action/.github/workflows/review.yml@v0
        with:
            folder: apps/web
            dashboard: https://refracto.example

# Shared
env:
    CI: 1
`)
})

describe("a file that has the project's job already", () => {
  const update = (existing: string | null, captureOn: string | null = "https://capture.example") =>
    updateWorkflow({ ...OPTIONS, captureOn, existing })

  const EDITED = write().replace(
    "      dashboard:",
    "      before-build: |\n        pnpm build\n\n        pnpm tokens\n      dashboard:"
  )

  it("only changes where the pictures are taken", () => {
    expect(update(EDITED)).toBe(EDITED.replace("capture-on: refracto", "capture-on: https://capture.example"))
    expect(update(EDITED, "refracto")).toBe(EDITED)
  })

  it("opts into GitHub and removes the override to restore the default farm", () => {
    const without = EDITED.replace("      capture-on: refracto\n", "")

    const github = EDITED.replace("capture-on: refracto", "capture-on: github")
    expect(update(without, "github")).toBe(github)
    expect(update(github, null)).toBe(without)
    expect(update(EDITED, null)).toBe(without)
    expect(update(without, null)).toBe(without)
    expect(update(without, "refracto")).toBe(EDITED)
  })

  it("finds the place behind a comment, wherever that stands", () => {
    const file = EDITED.replace("      capture-on:", "# Ask Ada first\n    # Not on GitHub\n      capture-on:")

    expect(update(file)).toBe(file.replace("capture-on: refracto", "capture-on: https://capture.example"))
  })

  it("leaves the jobs of other projects alone", () => {
    const other = `  blog:\n    uses: some/workflow\n    with:\n      dashboard: "https://refracto.example/blog"\n      capture-on: refracto\n`
    const file = write({ captureOn: null }).replace("jobs:\n", `jobs:\n${other}`)

    expect(update(`${file}${other.replace("blog:", "docs:")}`)).toBe(
      `${file}      capture-on: https://capture.example\n${other.replace("blog:", "docs:")}`
    )
  })

  it("keeps the file's line breaks", () => {
    const windows = EDITED.replaceAll("\n", "\r\n")

    expect(update(windows, "refracto")).toBe(windows)
  })

  it("gets the job when it has none", () => {
    expect(update(null, "refracto")).toBe(write())
    expect(update("jobs:\n  blog:\n    uses: some/workflow\n")).toContain("\n  design-system:\n")
  })
})

describe("letting people start a workflow by hand", () => {
  it.each([
    ["on:\n  pull_request:\n\njobs:\n", "on:\n  pull_request:\n  workflow_dispatch:\n\njobs:\n"],
    [
      "on:\n    push:\n        branches: [main] # ours\n    # A note\njobs:\n",
      "on:\n    push:\n        branches: [main] # ours\n    workflow_dispatch:\n    # A note\njobs:\n"
    ],
    ["on:\n  - push\njobs:\n", "on:\n  - push\n  - workflow_dispatch\njobs:\n"],
    ["on:\n- push\njobs:\n", "on:\n- push\n- workflow_dispatch\njobs:\n"],
    ["on: push\njobs:\n", "on: [push, workflow_dispatch]\njobs:\n"],
    ['"on": [push] # ours\njobs:\n', '"on": [workflow_dispatch, push] # ours\njobs:\n'],
    ["on: { push: {} }\njobs:\n", "on: { workflow_dispatch: {}, push: {} }\njobs:\n"],
    ["on:\r\n  push:\r\njobs:\r\n", "on:\r\n  push:\r\n  workflow_dispatch:\r\njobs:\r\n"]
  ])("adds one line, and keeps the rest (%j)", (before, after) => {
    expect(hasManualStart(before)).toBe(false)
    expect(allowManualStart(before)).toBe(after)
    expect(hasManualStart(after)).toBe(true)
  })

  it("changes nothing when people can start it already", () => {
    expect(hasManualStart(write())).toBe(true)
    expect(allowManualStart(write())).toBe(write())
  })

  it("isn’t fooled by the words elsewhere in the file", () => {
    const file = "on:\n  push: # no workflow_dispatch\njobs:\n  workflow_dispatch:\n"

    expect(hasManualStart(file)).toBe(false)
    expect(allowManualStart(file)).toBe(
      "on:\n  push: # no workflow_dispatch\n  workflow_dispatch:\njobs:\n  workflow_dispatch:\n"
    )
  })

  it("keeps a comment next to a trigger list that starts on the next line", () => {
    expect(allowManualStart("on: # When to check\n  push:\njobs:\n")).toBe(
      "on: # When to check\n  push:\n  workflow_dispatch:\njobs:\n"
    )
  })

  it.each([
    ["on:\n  [push, pull_request] # Both", "on:\n  [workflow_dispatch, push, pull_request] # Both"],
    ["on:\n  { push: {} }", "on:\n  { workflow_dispatch: {}, push: {} }"],
    ["on:\n  push", "on:\n  [push, workflow_dispatch]"],
    ["on:\n  # Each push\n  push:", "on:\n  # Each push\n  push:\n  workflow_dispatch:"]
  ])("adds it to triggers that start on the next line: %s", (before, after) => {
    expect(allowManualStart(`${before}\njobs:\n`)).toBe(`${after}\njobs:\n`)
    expect(hasManualStart(after)).toBe(true)
  })

  it("looks at the names of the triggers, not at their settings", () => {
    const file =
      "on:\n  push:\n    paths:\n      - .github/workflows/workflow_dispatch.yml\n      - workflow_dispatch\njobs:\n"

    expect(hasManualStart(file)).toBe(false)
    expect(hasManualStart(allowManualStart(file))).toBe(true)
    expect(hasManualStart("on:\n  push:\n    paths: [workflow_dispatch.yml]\njobs:\n")).toBe(false)
  })

  it.each([
    "on: workflow_dispatch",
    "on: [push, 'workflow_dispatch'] # Both",
    "on: { workflow_dispatch: {}, push: {} }",
    "on: [\n  push,\n  workflow_dispatch\n]",
    "on:\n- push\n- workflow_dispatch",
    'on:\n  "workflow_dispatch":\n    inputs: {}'
  ])("finds it in every way to write triggers: %s", (triggers) => {
    expect(hasManualStart(`${triggers}\njobs:\n`)).toBe(true)
  })

  it("leaves a file alone that never says when it starts", () => {
    expect(allowManualStart("jobs:\n")).toBe("jobs:\n")
  })
})
