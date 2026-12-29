import { imagesIn } from "@better-apps/refracto/adapters/objectStorage"
import { writeBlob } from "@better-apps/refracto/engine/blobs"
import { memoryObjects } from "@better-apps/refracto/fixtures/memoryObjects"
import { memoryRecords } from "@better-apps/refracto/fixtures/memoryRecords"
import { contrast, createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { hashBytes } from "@better-apps/refracto/hash"
import { createLocalSource } from "@better-apps/refracto/review/local/createLocalSource"
import { PNG } from "pngjs"
import { expect, it } from "vite-plus/test"
import { listProblems } from "./accessibility.ts"
import { listComponents, showComponent } from "./components.ts"
import { prepareProject } from "./fixtures/dashboard.ts"
import { search, type SearchFlags } from "./search.ts"
import { showStoryIssues } from "./storyIssues.ts"

const picture = PNG.sync.write(new PNG({ width: 40, height: 20 }))
const now = () => new Date("2026-03-02T12:00:00Z")

const story = (storyId: string, title: string, name: string, { isNew = false, hasIssue = false } = {}) =>
  createResult({
    key: `${storyId}/default`,
    storyId,
    title,
    name,
    outcome: {
      status: "captured",
      content: null,
      visual: { status: "unchanged", image: hashBytes(picture), unstable: false },
      accessibility: {
        status: "checked",
        reused: false,
        strict: false,
        violations: hasIssue ? [{ ...contrast, isNew }] : []
      }
    }
  })

/** Opens a dashboard with the server's own code behind it, so that both sides have to agree. */
async function prepare() {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()
  const records = memoryRecords()
  const blobs = imagesIn(memoryObjects())
  await writeBlob(blobs, picture)

  await records.saveRun({
    ...createRun([
      story("inputs-button--primary", "Inputs/Button", "Primary", { hasIssue: true }),
      story("inputs-button--small", "Inputs/Button", "Small"),
      story("pages-home--default", "Pages/Home", "Default")
    ]),
    id: "2026-03-01T10-00-00-5123-1Z",
    startedAt: "2026-03-01T10:00:00Z",
    branch: "main"
  })

  await records.saveRun({
    ...createRun([story("inputs-button--primary", "Inputs/Button", "Primary", { hasIssue: true, isNew: true })]),
    id: "2026-03-02T10-00-00-5123-1Z",
    startedAt: "2026-03-02T10:00:00Z",
    branch: "buttons",
    title: "New buttons",
    pullRequest: { number: 142, url: "https://github.com/contoso/shop/pull/142", title: "New buttons" }
  })

  dashboard.source = createLocalSource({
    project: "shop",
    projectDir: ".",
    configFile: null,
    blobs,
    records,
    readCheckout: async () => ({ branch: "main", commit: "abc" }),
    me: null,
    findStorybook: async () => ({ state: "missing" })
  })

  const read = async (command: () => Promise<number | void>) => {
    clearOutput()
    await command()

    const text = readOutput()

    return text.startsWith("{") ? text : text.replaceAll(/ {2,}/g, " | ")
  }

  return { keys, parts: { keys, now }, read }
}

it("lists the accessibility issues of the project by rule", async () => {
  const { keys, read } = await prepare()

  const text = await read(() => listProblems({}, keys))

  expect(text).toContain("inputs-button--primary")
  expect(text).toContain("refracto accessibility --rule color-contrast")
  expect(await read(() => listProblems({ rule: "color-contrast" }, keys))).toContain(contrast.elements[0]!.html)

  const { problems } = JSON.parse(await read(() => listProblems({ json: true }, keys)))
  expect(problems).toMatchObject([{ rule: "color-contrast", places: [{ story: "inputs-button--primary" }] }])
})

it("helps with a mistyped rule", async () => {
  const { keys } = await prepare()

  await expect(listProblems({ rule: "colour-contrast" }, keys)).rejects.toMatchObject({
    message: "No story breaks the rule colour-contrast. Did you mean color-contrast?",
    next: "refracto accessibility"
  })
})

it("shows what is wrong with each element of a story, and how to ignore it in exactly this run", async () => {
  const { keys, read } = await prepare()
  const flags = { run: "142" }

  const text = await read(() => showStoryIssues("inputs-button--primary", flags, keys))

  expect(text).toContain("1 new issue")
  expect(text).toContain(contrast.elements[0]!.html)
  expect(text).toContain("refracto show inputs-button--primary --run 142 | See the picture")
  expect(text).toContain("refracto ignore inputs-button--primary --run 2026-03-02T10-00-00-5123-1Z --reason")

  expect(await showStoryIssues("inputs-button--primary", { ...flags, json: true }, keys)).toBe(1)

  const report = JSON.parse(await read(() => showStoryIssues("inputs-button--primary", { ...flags, json: true }, keys)))
  expect(report).toMatchObject({
    run: { pullRequest: { number: 142 } },
    issues: [{ rule: "color-contrast", state: "new", modes: ["default"] }]
  })
})

it("shows one rule of a story, and helps with a mistyped one", async () => {
  const { keys, read } = await prepare()
  const show = (rule: string) => showStoryIssues("inputs-button--primary", { run: "142", rule }, keys)

  expect(await read(() => show("color-contrast"))).toContain(contrast.elements[0]!.html)

  await expect(show("colour-contrast")).rejects.toMatchObject({
    code: "invalidOption",
    message: "This story doesn't break the rule colour-contrast. Did you mean color-contrast?",
    next: "refracto accessibility inputs-button--primary --run 142"
  })
})

it("lists the components in their groups, and finds some of them", async () => {
  const { parts, read } = await prepare()

  const text = await read(() => listComponents({}, parts))
  expect(text).toMatch(/Inputs\nButton \| 2 stories .*1 accessibility issue/)
  expect(text).toContain("Pages\nHome")

  expect(await read(() => listComponents({ find: "hom" }, parts))).not.toContain("Button")
  expect(await read(() => listComponents({ find: "nothing" }, parts))).toContain("No components like this")
})

it("shows a component by its name", async () => {
  const { parts, read } = await prepare()

  const text = await read(() => showComponent("button", {}, parts))
  expect(text).toContain("inputs-button--small")

  expect(JSON.parse(await read(() => showComponent("Button", { json: true }, parts)))).toMatchObject({
    name: "Button",
    group: "Inputs",
    stories: [{ id: "inputs-button--primary", modes: ["default"] }, { id: "inputs-button--small" }]
  })

  await expect(showComponent("Buton", {}, parts)).rejects.toMatchObject({
    code: "componentNotFound",
    message: "There is no component called Buton. Did you mean Button?"
  })
})

it("searches everything, or only one kind", async () => {
  const { parts, read } = await prepare()
  const find = (text: string, flags: SearchFlags = {}) => read(() => search([text], flags, parts))

  const text = await find("button")
  expect(text).toContain("Pull requests\n#142 | New buttons")
  expect(text).toContain("Components\nButton")
  // What has exactly this name leads.
  expect(text.indexOf("Components")).toBeLessThan(text.indexOf("Pull requests"))
  expect(text).toContain("refracto components show inputs-button | See its stories and changes")

  expect(await find("button", { kind: "stories" })).not.toContain("Pull requests")
  expect(await find("buttom")).toContain("Nothing has “buttom” in its name. This is what has “button”:")
  expect(await find("qqqqqq")).toContain("Nothing has “qqqqqq” in its name")

  const { counts, results } = JSON.parse(await find("button", { json: true }))
  expect(counts).toMatchObject({ "pull-requests": 1, components: 1, stories: 2 })
  expect(results).toContainEqual(expect.objectContaining({ kind: "pull-requests", state: "review" }))

  await expect(search([" "], {}, parts)).rejects.toMatchObject({ code: "invalidOption" })
})
