import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { describe, expect, it } from "vite-plus/test"
import { createFakeModuleStorybook } from "../../fixtures/fakeModuleStorybook.ts"
import { createFakeViteStorybook } from "../../fixtures/fakeStorybook.ts"
import { editFiles, findSame, readFingerprints, readReason, THREE_STORIES } from "../../fixtures/fingerprints.ts"
import { hashBytes } from "../../hash.ts"
import type { BuildReader } from "./buildReader.ts"
import { readFileForEachStory } from "./fileForEachStory.ts"
import { readFinishedFiles } from "./finishedFiles.ts"
import { readModulesInFiles } from "./modulesInFiles/readModulesInFiles.ts"
import { BUILD_READERS } from "./takeApart.ts"

const hash = (text: string) => hashBytes(text).slice(0, 8)

/** What is different in the finished files of a Storybook. */
interface Look {
  /** What the menu shows. */
  value?: string
  /** What a module says that the card and the menu load. */
  label?: string
  /** The style of the card, and the picture in it. */
  color?: string
  picture?: string
  /** A style that the page loads for all stories. */
  theme?: string
  /** What runs before every story. */
  preview?: string
  moreStories?: Record<string, string>
  copiedFiles?: Record<string, string>
}

interface Sample {
  format: string
  reader: BuildReader
  /** Builds a Storybook with a button, a card, and a menu. */
  build(this: void, look?: Look): Promise<string>
}

/** One for each format. A new reader needs one, too. */
const SAMPLES: Sample[] = [
  {
    format: "a file for each story file",
    reader: readFileForEachStory,
    async build({
      value = "navy",
      label = "New",
      color = "red",
      picture = "sun",
      theme = "light",
      preview = "",
      moreStories,
      copiedFiles
    } = {}) {
      const pictureFile = `sky-${hash(picture)}.png`
      const style = `h1{color:${color};background:url(./${pictureFile})}`
      const labelFile = `label-${hash(label)}.js`

      const buildDir = await createFakeViteStorybook(
        {
          ...THREE_STORIES,
          card: `import "./${labelFile}";import "./card-${hash(style)}.css"`,
          menu: `import "./${labelFile}";draw("${value}")`,
          ...moreStories
        },
        {
          files: {
            [`assets/${pictureFile}`]: picture,
            [`assets/${labelFile}`]: `export default "${label}"`,
            [`assets/card-${hash(style)}.css`]: style,
            [`assets/iframe-${hash(theme)}.css`]: theme,
            ...copiedFiles
          }
        }
      )

      await editFiles(buildDir, /iframe-.*\.js$/, (script) => `${preview};${script}`)

      return editFiles(buildDir, /iframe\.html$/, (page) => `${page}<link href="./assets/iframe-${hash(theme)}.css">`)
    }
  },
  {
    format: "many modules in one file",
    reader: readModulesInFiles,
    async build({
      value = "navy",
      label = "New",
      color = "red",
      picture = "sun",
      theme = "light",
      preview,
      moreStories,
      copiedFiles
    } = {}) {
      const pictureFile = `static/sky.${hash(picture)}.png`

      const buildDir = await createFakeModuleStorybook(
        {
          ...THREE_STORIES,
          card: "draw(load('./src/label.js'))",
          menu: `draw("${value}",load('./src/label.js'))`,
          ...moreStories
        },
        {
          preview,
          modules: { "./src/label.js": `module.exports="${label}"` },
          styles: { card: `h1{color:${color};background:url(${pictureFile})}` },
          files: { [pictureFile]: picture, [`main.${hash(theme)}.css`]: theme, ...copiedFiles }
        }
      )

      return editFiles(buildDir, /iframe\.html$/, (page) => `${page}<link href="main.${hash(theme)}.css">`)
    }
  }
]

it("has a sample for every reader", () => {
  expect(new Set(SAMPLES.map(({ reader }) => reader))).toEqual(new Set(BUILD_READERS))
})

describe.each(SAMPLES)("a build with $format", ({ reader, build }) => {
  it("can only be read by its own reader", async () => {
    const buildDir = await build()
    const page = await readFile(path.join(buildDir, "iframe.html"), "utf8")
    const storyFiles = new Set(Object.keys(THREE_STORIES).map((id) => `./src/${id}.stories.ts`))
    const files = await readFinishedFiles(buildDir, page, storyFiles)
    const results = await Promise.all(BUILD_READERS.map(async (read) => ({ read, storybook: await read(files) })))

    const able = results.filter(({ storybook }) => storybook && !("reason" in storybook))
    expect(able.map(({ read }) => read)).toEqual([reader])
  })

  it("changes nothing when it's built again", async () => {
    const [before, after] = [await readFingerprints(build()), await readFingerprints(build())]

    expect(findSame(before, after)).toEqual(["button", "card", "menu"])
    expect(after.shared).toBe(before.shared)
  })

  // Some of these have no import in the source that leads from the story to the changed file. The finished files show all of them.
  it.each<[string, Look, string[]]>([
    ["one story", { value: "teal" }, ["button", "card"]],
    ["a module that two stories load", { label: "Old" }, ["button"]],
    ["a style, or a file that Sass or `@import` puts into it", { color: "blue" }, ["button", "menu"]],
    ["a picture in a style", { picture: "moon" }, ["button", "menu"]],
    ["what runs before every story", { preview: "globalThis.theme='dark'" }, []],
    ["the theme of Tailwind, which makes one style for all stories", { theme: "dark" }, []]
  ])("changes only the stories that show a change to %s", async (_name, look, same) => {
    const before = await readFingerprints(build())
    const after = await readFingerprints(build(look))

    expect(findSame(before, after)).toEqual(same)
    expect(after.shared === before.shared).toBe(same.length > 0)
  })

  it("keeps the others the same when a story is added or removed", async () => {
    const few = await readFingerprints(build())
    const more = await readFingerprints(build({ moreStories: { dialog: "draw('Dialog')" } }))

    expect(findSame(few, more)).toEqual(["button", "card", "menu"])
    expect(findSame(more, few)).toEqual(["button", "card", "menu"])
  })

  it("isn't confused by a script in another format that was only copied", async () => {
    const copiedFiles = {
      "chart.js": "(self.webpackChunkchart=self.webpackChunkchart||[]).push([[1],{23:e=>{e.exports=1}}]);"
    }

    const before = await readFingerprints(build({ copiedFiles }))
    const after = await readFingerprints(build({ copiedFiles, value: "teal" }))

    expect(findSame(before, after)).toEqual(["button", "card"])
  })

  it("expects a story to ask for its own script, but not for that of another story", async () => {
    const buildDir = await build()
    const { covers, expects } = await readFingerprints(buildDir)
    const files = (await readdir(buildDir, { recursive: true })).map((file) => file.split(path.sep).join("/"))
    const script = files.find((file) => /(?:^|\/)card[-.].*\.js$/.test(file))!

    expect([expects("card", script), expects("menu", script), covers(script)]).toEqual([true, false, true])
  })

  it("doesn't guess when it can't find the file of a story", async () => {
    const buildDir = await editFiles(await build(), /index\.json$/, (index) =>
      index.replace("./src/menu.stories.ts", "./src/lost.stories.ts")
    )

    expect(await readReason(buildDir)).not.toBeNull()
  })
})
