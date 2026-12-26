import { readdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import type { StoryFingerprints } from "../contracts/storyFingerprints.ts"
import { createFakeStorybook, createFakeViteStorybook } from "../fixtures/fakeStorybook.ts"
import { fingerprintViteBuild } from "./viteBuild.ts"

const stories = { button: "draw('Button')", card: "draw('Card')", menu: "draw('Menu')" }

async function read(buildDir: string | Promise<string>): Promise<StoryFingerprints> {
  const fingerprints = await fingerprintViteBuild(await buildDir)

  if (!fingerprints) {
    throw new Error("The build wasn't understood.")
  }

  return fingerprints
}

/** Lists the stories that have the same fingerprint in both builds. */
function findSame(before: StoryFingerprints, after: StoryFingerprints): string[] {
  return [...after.stories].flatMap(([id, story]) => (before.stories.get(id) === story ? [id] : []))
}

/** Changes a finished build, whose names stay the same. */
async function editFiles(buildDir: string, files: RegExp, edit: (content: string) => string): Promise<string> {
  const names = (await readdir(buildDir, { recursive: true })).filter((name) => files.test(name))
  await Promise.all(
    names.map(async (name) => {
      const file = path.join(buildDir, name)
      await writeFile(file, edit(await readFile(file, "utf8")))
    })
  )

  return buildDir
}

it("changes only the fingerprint of the story whose file changed", async () => {
  const before = await read(createFakeViteStorybook(stories))
  const after = await read(createFakeViteStorybook({ ...stories, card: "draw('Bigger card')" }))

  expect(findSame(before, after)).toEqual(["button", "menu"])
  expect(after.shared).toBe(before.shared)
})

it("keeps the others the same when a story is added or removed", async () => {
  const before = await read(createFakeViteStorybook(stories))
  const { button, menu } = stories
  const after = await read(createFakeViteStorybook({ button, dialog: "draw('Dialog')", menu }))

  expect(findSame(before, after)).toEqual(["button", "menu"])
})

it("changes every story that loads a changed file, directly or through another one", async () => {
  // Both files load each other, and the style only has a name in one of them.
  const files = (color: string, name = "a1b2c3d4") => ({
    [`assets/list-${name}.js`]: `import"./item-${name}.js";document.append(new URL("theme-${name}.css",import.meta.url))`,
    [`assets/item-${name}.js`]: `import"./list-${name}.js"`,
    [`assets/theme-${name}.css`]: `h1{color:${color}}`
  })

  const withMenu = (name?: string) => ({ ...stories, menu: `import("./list-${name ?? "a1b2c3d4"}.js")` })
  const before = await read(createFakeViteStorybook(withMenu(), { files: files("red") }))
  const repainted = await read(createFakeViteStorybook(withMenu(), { files: files("blue") }))
  const renamed = await read(createFakeViteStorybook(withMenu("e5f6a7b8"), { files: files("red", "e5f6a7b8") }))

  expect(findSame(before, repainted)).toEqual(["button", "card"])
  expect(findSame(before, renamed)).toEqual(["button", "card", "menu"])
})

it.each<[string, () => Promise<string>]>([
  ["a file that all of them load", () => createFakeViteStorybook(stories, { shared: "globalThis.theme = 'dark'" })],
  [
    "the page itself",
    async () =>
      editFiles(await createFakeViteStorybook(stories), /iframe\.html$/, (page) => page.replace("<main", "<hr><main"))
  ],
  [
    "a file that nothing seems to load",
    () => createFakeViteStorybook(stories, { files: { "assets/icon-a1b2c3d4.svg": "<svg/>" } })
  ]
])("changes every story after a change to %s", async (_name, build) => {
  const before = await read(createFakeViteStorybook(stories))
  const after = await read(build())

  expect(findSame(before, after)).toEqual([])
})

it.each(["png", "css"])(
  "changes a story that shows the name of a .%s file when only that name changes",
  async (type) => {
    const withFile = (file: string) =>
      read(createFakeViteStorybook({ ...stories, card: `draw("${file}")` }, { files: { [`assets/${file}`]: "same" } }))

    expect(findSame(await withFile(`first.${type}`), await withFile(`second.${type}`))).toEqual(["button", "menu"])
  }
)

it("changes every story when two files that nothing seems to load change places", async () => {
  const withFiles = (first: string, second: string) =>
    read(createFakeViteStorybook(stories, { files: { "assets/first.json": first, "assets/second.json": second } }))

  expect(findSame(await withFiles("1", "2"), await withFiles("2", "1"))).toEqual([])
})

it("expects a story to ask for its own files, but not for those of another story", async () => {
  const card = 'draw(new URL("card.png",import.meta.url))'

  const { expects } = await read(
    createFakeViteStorybook(
      { ...stories, card },
      { files: { "assets/card.png": "", "assets/loose.png": "", "logo.svg": "" } }
    )
  )

  const files = ["iframe.html", "assets/card.png", "assets/loose.png", "logo.svg", "assets/missing.png"]

  expect(files.filter((file) => expects("card", file))).toEqual(files)
  expect(files.filter((file) => !expects("button", file))).toEqual(["assets/card.png"])
})

it("says when the change is in something that every story loads", async () => {
  const before = await read(createFakeViteStorybook(stories))
  const page = await createFakeViteStorybook(stories)
  await editFiles(page, /iframe-.*\.js$/, (script) => `globalThis.theme="dark";${script}`)

  expect((await read(page)).shared).not.toBe(before.shared)
})

it("covers what Vite built, and not the files that are only copied", async () => {
  const { covers } = await read(createFakeViteStorybook(stories, { files: { "assets/a-1.png": "", "logo.svg": "" } }))

  expect(["iframe.html", "index.json", "assets/a-1.png", "assets/missing.png", "logo.svg"].filter(covers)).toEqual([
    "iframe.html",
    "index.json",
    "assets/a-1.png"
  ])
})

it.each<[string, () => Promise<string>]>([
  ["another builder", () => createFakeStorybook(stories)],
  [
    "a story file that isn't in the list",
    async () =>
      editFiles(await createFakeViteStorybook(stories), /iframe-/, (script) => script.replace('"./src/menu.', '"./'))
  ],
  [
    "a second list",
    async () => editFiles(await createFakeViteStorybook(stories), /iframe-/, (script) => `${script};${script}`)
  ],
  [
    "a list of early files that isn't JSON",
    async () => editFiles(await createFakeViteStorybook(stories), /iframe-/, (script) => script.replace('["./', "['./"))
  ],
  [
    "an early file that isn't in the list",
    async () => editFiles(await createFakeViteStorybook(stories), /iframe-/, (script) => script.replace("([1,", "([9,"))
  ],
  [
    "another way to load files early",
    async () => editFiles(await createFakeViteStorybook(stories), /iframe-/, (script) => script.replace("m.f||", ""))
  ]
])("doesn't guess when it finds %s", async (_name, build) => {
  expect(await fingerprintViteBuild(await build())).toBeNull()
})
