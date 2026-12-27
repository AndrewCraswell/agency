import { describe, expect, it } from "vite-plus/test"
import { createFakeViteStorybook } from "../../fixtures/fakeStorybook.ts"
import { editFiles, findSame, readFingerprints, readReason, THREE_STORIES } from "../../fixtures/fingerprints.ts"

// What every format has to do is in `takeApart.test.ts`.
describe("a build with a file for each story file", () => {
  it("changes every story that loads a changed file, directly or through another one", async () => {
    // Both files load each other, and the style only has a name in one of them.
    const files = (color: string, name = "a1b2c3d4") => ({
      [`assets/list-${name}.js`]: `import"./item-${name}.js";document.append(new URL("theme-${name}.css",import.meta.url))`,
      [`assets/item-${name}.js`]: `import"./list-${name}.js"`,
      [`assets/theme-${name}.css`]: `h1{color:${color}}`
    })

    const withMenu = (name?: string) => ({ ...THREE_STORIES, menu: `import("./list-${name ?? "a1b2c3d4"}.js")` })
    const before = await readFingerprints(createFakeViteStorybook(withMenu(), { files: files("red") }))
    const repainted = await readFingerprints(createFakeViteStorybook(withMenu(), { files: files("blue") }))

    const renamed = await readFingerprints(
      createFakeViteStorybook(withMenu("e5f6a7b8"), { files: files("red", "e5f6a7b8") })
    )

    expect(findSame(before, repainted)).toEqual(["button", "card"])
    expect(findSame(before, renamed)).toEqual(["button", "card", "menu"])
  })

  it.each<[string, () => Promise<string>]>([
    [
      "a file that all of them load",
      () => createFakeViteStorybook(THREE_STORIES, { shared: "globalThis.theme = 'dark'" })
    ],
    [
      "the page itself",
      async () =>
        editFiles(await createFakeViteStorybook(THREE_STORIES), /iframe\.html$/, (page) =>
          page.replace("<main", "<hr><main")
        )
    ],
    [
      "a file that nothing seems to load",
      () => createFakeViteStorybook(THREE_STORIES, { files: { "assets/icon-a1b2c3d4.svg": "<svg/>" } })
    ]
  ])("changes every story after a change to %s", async (_name, build) => {
    const before = await readFingerprints(createFakeViteStorybook(THREE_STORIES))
    const after = await readFingerprints(build())

    expect(findSame(before, after)).toEqual([])
  })

  it.each(["png", "css"])(
    "changes a story that shows the name of a .%s file when only that name changes",
    async (type) => {
      const withFile = (file: string) =>
        readFingerprints(
          createFakeViteStorybook(
            { ...THREE_STORIES, card: `draw("${file}")` },
            { files: { [`assets/${file}`]: "same" } }
          )
        )

      expect(findSame(await withFile(`first.${type}`), await withFile(`second.${type}`))).toEqual(["button", "menu"])
    }
  )

  it("changes every story when two files that nothing seems to load change places", async () => {
    const withFiles = (first: string, second: string) =>
      readFingerprints(
        createFakeViteStorybook(THREE_STORIES, { files: { "assets/first.json": first, "assets/second.json": second } })
      )

    expect(findSame(await withFiles("1", "2"), await withFiles("2", "1"))).toEqual([])
  })

  it("expects a story to ask for its own files, but not for those of another story", async () => {
    const card = 'draw(new URL("card.png",import.meta.url))'

    const { expects } = await readFingerprints(
      createFakeViteStorybook(
        { ...THREE_STORIES, card },
        { files: { "assets/card.png": "", "assets/loose.png": "", "logo.svg": "" } }
      )
    )

    const files = ["iframe.html", "assets/card.png", "assets/loose.png", "logo.svg", "assets/missing.png"]

    expect(files.filter((file) => expects("card", file))).toEqual(files)
    expect(files.filter((file) => !expects("button", file))).toEqual(["assets/card.png"])
  })

  it("says when the change is in something that every story loads", async () => {
    const before = await readFingerprints(createFakeViteStorybook(THREE_STORIES))
    const page = await createFakeViteStorybook(THREE_STORIES)
    await editFiles(page, /iframe-.*\.js$/, (script) => `globalThis.theme="dark";${script}`)

    expect((await readFingerprints(page)).shared).not.toBe(before.shared)
  })

  it.each([
    "(e,t,n)=>{n('./src/menu.stories.ts')}",
    "function(e,t,n){n('./src/menu.stories.ts')}",
    "e=>{e.exports=1}",
    "\n/*!*** ./src ***!*/\n/***/ ((module, exports, load) => {\n\nload('./src/menu.stories.ts')\n\n/***/ })"
  ])("doesn't take the modules of another bundler for a list of stories: %j", async (code) => {
    const modules = Object.keys(THREE_STORIES).map((id) => `"./src/${id}.stories.ts":${code}`)
    const buildDir = await createFakeViteStorybook(THREE_STORIES)
    await editFiles(buildDir, /iframe-/, () => `({${modules.join(",")}})`)

    expect(await readReason(buildDir)).toContain("doesn’t recognize the finished files")
  })

  it("reads a list with a story that the page already has", async () => {
    const buildWith = async (text: string) =>
      editFiles(await createFakeViteStorybook({ ...THREE_STORIES, card: `draw('${text}')` }), /iframe-/, (script) =>
        script.replace(
          /(?<="\.\/src\/menu\.stories\.ts":).*?(?=,\s*"|\s*\})/s,
          "()=>n(()=>Promise.resolve().then(()=>x),void 0)"
        )
      )

    expect(findSame(await readFingerprints(buildWith("one")), await readFingerprints(buildWith("two")))).toEqual([
      "button",
      "menu"
    ])
  })

  it("covers what Vite built, and not the files that are only copied", async () => {
    const { covers } = await readFingerprints(
      createFakeViteStorybook(THREE_STORIES, { files: { "assets/a-1.png": "", "logo.svg": "" } })
    )

    expect(["iframe.html", "index.json", "assets/a-1.png", "assets/missing.png", "logo.svg"].filter(covers)).toEqual([
      "iframe.html",
      "index.json",
      "assets/a-1.png"
    ])
  })

  it.each<[string, () => Promise<string>]>([
    [
      "a story file that isn't in the list",
      async () =>
        editFiles(await createFakeViteStorybook(THREE_STORIES), /iframe-/, (script) =>
          script.replace('"./src/menu.', '"./')
        )
    ],
    [
      "a second list",
      async () => editFiles(await createFakeViteStorybook(THREE_STORIES), /iframe-/, (script) => `${script};${script}`)
    ],
    [
      "a list of early files that isn't JSON",
      async () =>
        editFiles(await createFakeViteStorybook(THREE_STORIES), /iframe-/, (script) => script.replace('["./', "['./"))
    ],
    [
      "an early file that isn't in the list",
      async () =>
        editFiles(await createFakeViteStorybook(THREE_STORIES), /iframe-/, (script) => script.replace("([1,", "([9,"))
    ],
    [
      "another way to load files early",
      async () =>
        editFiles(await createFakeViteStorybook(THREE_STORIES), /iframe-/, (script) => script.replace("m.f||", ""))
    ]
  ])("doesn't guess when it finds %s", async (_name, build) => {
    expect(await readReason(build())).toContain("doesn’t recognize the finished files")
  })
})
