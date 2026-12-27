import { readdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { describe, expect, it } from "vite-plus/test"
import type { StoryFingerprints } from "../../contracts/storyFingerprints.ts"
import { createFakeModuleStorybook } from "../../fixtures/fakeModuleStorybook.ts"
import { createFakeStorybook, createFakeViteStorybook } from "../../fixtures/fakeStorybook.ts"
import { hashBytes } from "../../hash.ts"
import { fingerprintStories } from "./fingerprintStories.ts"

const stories = { button: "draw('Button')", card: "draw('Card')", menu: "draw('Menu')" }

const COPIED_BUNDLE = "(self.webpackChunkchart=self.webpackChunkchart||[]).push([[1],{23:e=>{e.exports=1}}]);"

async function read(buildDir: string | Promise<string>): Promise<StoryFingerprints> {
  const result = await fingerprintStories(await buildDir)

  if (!result.fingerprints) {
    throw new Error(result.reason)
  }

  return result.fingerprints
}

async function readReason(buildDir: string | Promise<string>): Promise<string | null> {
  const result = await fingerprintStories(await buildDir)

  return result.fingerprints ? null : result.reason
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

const hash = (text: string) => hashBytes(text).slice(0, 8)

/** What is different in the finished files of a Storybook. */
interface Look {
  color?: string
  picture?: string
  value?: string
  theme?: string
}

describe("a build with a file for each story file", () => {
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
        read(
          createFakeViteStorybook({ ...stories, card: `draw("${file}")` }, { files: { [`assets/${file}`]: "same" } })
        )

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

  it("isn't confused by a bundle from webpack that was only copied", async () => {
    const files = { "chart.js": COPIED_BUNDLE }
    const before = await read(createFakeViteStorybook(stories, { files }))
    const after = await read(createFakeViteStorybook({ ...stories, card: "draw('Bigger card')" }, { files }))

    expect(findSame(before, after)).toEqual(["button", "menu"])
  })

  it.each([
    "(e,t,n)=>{n('./src/menu.stories.ts')}",
    "function(e,t,n){n('./src/menu.stories.ts')}",
    "e=>{e.exports=1}",
    "\n/*!*** ./src ***!*/\n/***/ ((module, exports, load) => {\n\nload('./src/menu.stories.ts')\n\n/***/ })"
  ])("doesn't take the modules of another bundler for a list of stories: %j", async (code) => {
    const modules = Object.keys(stories).map((id) => `"./src/${id}.stories.ts":${code}`)
    const buildDir = await createFakeViteStorybook(stories)
    await editFiles(buildDir, /iframe-/, () => `({${modules.join(",")}})`)

    expect(await readReason(buildDir)).toContain("doesn’t recognize the finished files")
  })

  it("reads a list with a story that the page already has", async () => {
    const buildWith = async (text: string) =>
      editFiles(await createFakeViteStorybook({ ...stories, card: `draw('${text}')` }), /iframe-/, (script) =>
        script.replace(
          /(?<="\.\/src\/menu\.stories\.ts":).*?(?=,\s*"|\s*\})/s,
          "()=>n(()=>Promise.resolve().then(()=>x),void 0)"
        )
      )

    expect(findSame(await read(buildWith("one")), await read(buildWith("two")))).toEqual(["button", "menu"])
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
      async () =>
        editFiles(await createFakeViteStorybook(stories), /iframe-/, (script) => script.replace('["./', "['./"))
    ],
    [
      "an early file that isn't in the list",
      async () =>
        editFiles(await createFakeViteStorybook(stories), /iframe-/, (script) => script.replace("([1,", "([9,"))
    ],
    [
      "another way to load files early",
      async () => editFiles(await createFakeViteStorybook(stories), /iframe-/, (script) => script.replace("m.f||", ""))
    ]
  ])("doesn't guess when it finds %s", async (_name, build) => {
    expect(await readReason(build())).toContain("doesn’t recognize the finished files")
  })
})

describe("a build with many modules in one file", () => {
  const withLabels = { ...stories, card: "draw(load('./src/label.js'))", menu: "draw(load('./src/items.js'))" }

  const modules = {
    "./src/items.js": "module.exports=[load('./src/label.js')]",
    "./src/label.js": "module.exports='Card'",
    "./src/size.js": "module.exports=1"
  }

  const build = (
    changes: Partial<typeof withLabels> = {},
    options: NonNullable<Parameters<typeof createFakeModuleStorybook>[1]> = {}
  ) =>
    createFakeModuleStorybook(
      { ...withLabels, button: "draw('Button',load('./src/size.js'))", ...changes },
      { ...options, modules: { ...modules, ...options.modules } }
    )

  it("changes only the fingerprint of the story whose file changed", async () => {
    const before = await read(build())
    const after = await read(build({ card: "draw('Bigger card',load('./src/label.js'))" }))

    expect(findSame(before, after)).toEqual(["button", "menu"])
    expect(after.shared).toBe(before.shared)
  })

  it("changes every story that uses a changed module, directly or through another one", async () => {
    const before = await read(build())
    const after = await read(build({}, { modules: { "./src/label.js": "module.exports='New card'" } }))

    // The button's module is in the same file as the changed one.
    expect(findSame(before, after)).toEqual(["button"])
  })

  it("keeps the others the same when a story is added or removed", async () => {
    const before = await read(build())
    const more = { ...withLabels, button: "draw('Button',load('./src/size.js'))", dialog: "draw('Dialog')" }

    expect(findSame(before, await read(createFakeModuleStorybook(more, { modules })))).toEqual([
      "button",
      "card",
      "menu"
    ])
  })

  it("changes every story after a change to what runs before all of them", async () => {
    const before = await read(build({}, { preview: "load('./src/theme.js')", modules: { "./src/theme.js": "dark()" } }))
    const after = await read(build({}, { preview: "load('./src/theme.js')", modules: { "./src/theme.js": "light()" } }))

    expect(findSame(before, after)).toEqual([])
    expect(after.shared).not.toBe(before.shared)
  })

  it.each<[string, (text: string) => string]>([
    ["data that looks like the list of stories", (text) => `draw({"a":["./src/size.js","${text}"]})`],
    ["data that looks like the line of a story", (text) => `draw({"${text}":["./src/menu.stories.ts","${text}"]})`],
    ["a method that looks as if it loads a file", (text) => `draw.e("${text}").then(draw)`],
    ["a word in a regular expression", (text) => `try{draw()}catch{}/^${text}$/.test(id)`],
    [
      "a method of an app's own object that hides the loader",
      (text) => `[1].map(function(n){n.e("${text}").then(draw)})`
    ],
    ["the name of a field", (text) => `draw(new class extends Object{${text}=1})`]
  ])("notices a change to %s", async (_name, write) => {
    // Both words are the IDs of files, too.
    const before = await read(build({ button: `load('./src/size.js');${write("card")}` }))
    const after = await read(build({ button: `load('./src/size.js');${write("menu")}` }))

    expect(findSame(before, after)).toEqual(["card", "menu"])
  })

  it("notices a change to how a story is imported", async () => {
    const withType = async (type: number) =>
      editFiles(await build(), /\.js$/, (script) =>
        script
          .replaceAll(/"menu"(?=[\],])/g, "7")
          .replaceAll(/"button"(?=[\],])/g, "9")
          .replaceAll(/(?<=\["\.\/src\/card\.stories\.ts",)/g, `${type},`)
      )

    expect(findSame(await read(withType(7)), await read(withType(9)))).toEqual(["button", "menu"])
  })

  it("notices a change to a story that another one gets from the list", async () => {
    const card = String.raw`load("./src lazy recursive ^\\.\\/.*$")("./menu.stories.ts")`
    const before = await read(build({ card }))
    const after = await read(build({ card, menu: "draw('Bigger menu',load('./src/items.js'))" }))

    expect(findSame(before, after)).toEqual(["button"])
    expect(after.shared).toBe(before.shared)
  })

  it.each([
    `load.e("dialog").then(load.bind(load,"./src/size.js"))`,
    `load.e("dialog","high").then(load.bind(load,"./src/size.js"))`,
    `load.e(/*! import() */ "dialog").then(()=>load("./src/size.js"))`,
    `load.e(1e3).then(()=>load("./src/size.js"))`
  ])("notices a new style of what a story loads later with %s", async (card) => {
    const before = await read(build({ card }))
    const after = await read(build({ card }, { styles: { dialog: "h1{color:red}", 1000: "h1{color:red}" } }))

    // Only the scripts that use it changed, so the other stories would stay the same without the second style.
    expect(findSame(before, after)).not.toContain("card")
  })

  it.each<[string, (script: string) => string]>([
    ["the same name for all of them", (script) => script.replace(/n\.miniCssF=.*/, `n.miniCssF=e=>e+".css";`)],
    ["Rspack's own way to load it", (script) => script.replace(/n\.miniCssF=.*/, `n.k=e=>e+".css";`)],
    [
      "a list that looks different",
      (script) =>
        script
          .replace(/n\.miniCssF=.*/, `n.miniCssF=e=>e+".css";`)
          .replace(/\(\{"shared":1\}\)\[e\]/, "/shared/.test(e)")
    ]
  ])("notices when a story starts to use a style that others use, with %s", async (_name, edit) => {
    const buildWith = async (files: string) =>
      editFiles(
        await editFiles(await build({}, { styles: { shared: "h1{color:red}" } }), /^main/, (script) =>
          script.replace(/(?<="\.\/src\/button\.stories\.ts",)\[.*?\]/, files)
        ),
        /^runtime/,
        edit
      )

    const before = await read(buildWith(`["menu","button"]`))
    const after = await read(buildWith(`["shared","button"]`))

    expect(findSame(before, after)).toEqual(["card", "menu"])
  })

  describe("with two files that have the same modules", () => {
    const LINE_OF_BUTTON = /(?<="\.\/src\/button\.stories\.ts",)\["shared"/g

    /** Builds a second file like the shared one, and lets the button's story load one of the two. */
    const buildTwins = async (
      used: "shared" | "twin",
      { styles, edit = (script) => script }: { styles?: Record<string, string>; edit?: (script: string) => string } = {}
    ) => {
      const buildDir = await build({}, { styles })
      const name = (await readdir(buildDir)).find((file) => /^shared\..*\.js$/.test(file))!
      const script = await readFile(path.join(buildDir, name), "utf8")
      const twin = script.replace('[["shared"]', '[["shared","twin"]')
      await writeFile(path.join(buildDir, name), twin)
      await writeFile(path.join(buildDir, name.replace("shared", "twin")), edit(twin))

      return editFiles(buildDir, /^main/, (main) => main.replace(LINE_OF_BUTTON, `["${used}"`))
    }

    const useNumbers = async (buildDir: Promise<string>) =>
      editFiles(await buildDir, /\.js$/, (script) =>
        script.replaceAll(/"shared"(?=[\],])/g, "7").replaceAll(/"twin"(?=[\],])/g, "9")
      )

    it("changes no story when one of them gets the other file", async () => {
      expect(findSame(await read(buildTwins("shared")), await read(buildTwins("twin")))).toEqual([
        "button",
        "card",
        "menu"
      ])
    })

    it("changes no story when one of them gets the other file, and the files have numbers", async () => {
      const before = await read(useNumbers(buildTwins("shared")))
      const after = await read(useNumbers(buildTwins("twin")))

      expect(findSame(before, after)).toEqual(["button", "card", "menu"])
    })

    it("changes no story when the second file appears", async () => {
      const before = await read(useNumbers(build()))
      const after = await read(useNumbers(buildTwins("shared")))

      expect(findSame(before, after)).toEqual(["button", "card", "menu"])
    })

    it("notices that a story gets an ID without a file of its own", async () => {
      const buildWithout = async (used: "shared" | "twin") => {
        const buildDir = await buildTwins(used)
        const twin = (await readdir(buildDir)).find((file) => file.startsWith("twin"))!
        await rm(path.join(buildDir, twin))

        return buildDir
      }

      expect(findSame(await read(buildWithout("shared")), await read(buildWithout("twin")))).toEqual(["card", "menu"])
    })

    it.each<[string, Parameters<typeof buildTwins>[1]]>([
      ["has a style", { styles: { twin: "h1{color:red}" } }],
      ["has another style", { styles: { shared: "h1{color:red}", twin: "h1{color:blue}" } }],
      ["runs something", { edit: (script) => script.replace("}]);", "},n=>n('./src/label.js')]);") }],
      ["has another version of a module", { edit: (script) => script.replace("exports=1", "exports=2") }]
    ])("notices that a story gets the other file when that one %s", async (_name, options) => {
      const before = await read(buildTwins("shared", options))
      const after = await read(buildTwins("twin", options))

      expect(findSame(before, after)).not.toContain("button")
    })

    it.each<[string, (script: string) => string]>([
      ["the only name of a style", (script) => script.replace(/n\.miniCssF=.*/, `n.miniCssF=e=>"theme.css";`)],
      ["the same name for all of them", (script) => script.replace(/n\.miniCssF=.*/, `n.miniCssF=e=>e+".css";`)]
    ])("notices that a story gets a style with the other file, with %s", async (_name, edit) => {
      const options = { styles: { twin: "h1{color:red}" } }
      const before = await read(editFiles(await buildTwins("shared", options), /^runtime/, edit))
      const after = await read(editFiles(await buildTwins("twin", options), /^runtime/, edit))

      expect(findSame(before, after)).toEqual(["card", "menu"])
    })
  })

  describe("with another ID for a file", () => {
    /** Gives the shared file another ID wherever a story or a style is found by it. */
    const renameSharedFile = async (buildDir: Promise<string>, id: number | string) =>
      editFiles(
        await editFiles(await buildDir, /^(?!main).*\.js$/, (script) =>
          script.replaceAll(/(?<=\[\[)"shared"(?=\])|"shared"(?=:)/g, JSON.stringify(id))
        ),
        /^main/,
        (main) => main.replaceAll(/"shared"(?=,")/g, JSON.stringify(id))
      )

    it.each<[string, Parameters<typeof build>[1]]>([
      ["only has modules", {}],
      ["has a style", { styles: { shared: "h1{color:red}" } }]
    ])("changes no story when that file %s", async (_name, options) => {
      const before = await read(renameSharedFile(build({}, options), 7))
      const after = await read(renameSharedFile(build({}, options), 9))

      expect(findSame(before, after)).toEqual(["button", "card", "menu"])
      expect(after.shared).toBe(before.shared)
    })

    it.each<[string, number | string, string]>([
      ["a table for a number", 9, `n.f.consumes=e=>({9:["./src/label.js"]}[e]||[]).map(n)`],
      ["a table for a name", "extra", `n.f.consumes=e=>({extra:["./src/label.js"]}[e]||[]).map(n)`],
      ["a table for a name in quotes", "src/extra", `n.f.consumes=e=>({"src/extra":["./src/label.js"]}[e]||[]).map(n)`],
      ["a table for a name with a special letter", "über", `n.f.consumes=e=>({über:["./src/label.js"]}[e]||[]).map(n)`],
      ["a name with an escape", "extra", `n.f.consumes=e=>{"\\x65xtra"===e&&n("./src/label.js")}`],
      ["a name with a long escape", "extra", `n.f.consumes=e=>{"\\u0065xtra"===e&&n("./src/label.js")}`],
      ["a comparison", 9, `n.f.consumes=e=>{9===e&&n("./src/label.js")}`],
      ["a list of numbers", 9, `n.f.consumes=e=>{/^(5|9)$/.test(e)&&n("./src/label.js")}`],
      ["a range of numbers", 3, `n.f.consumes=e=>{/^[1-5]$/.test(e)&&n("./src/label.js")}`],
      ["a range that only has the old one", 4, `n.f.consumes=e=>{/^[5-9]$/.test(e)&&(globalThis.theme="red")}`],
      ["numbers that start with the same digit", 19, `n.f.consumes=e=>{/^(1[89]|5)$/.test(e)&&n("./src/label.js")}`],
      ["a pattern that ignores capitals", "extra", `n.f.consumes=e=>{/^EXTR[A-C]$/i.test(e)&&n("./src/label.js")}`],
      ["something that it can't read", 9, `n.f.consumes=e=>{n("./src/label.js"}`],
      ["a short way to write the number", 1000, `n.f.consumes=e=>{1e3===e&&n("./src/label.js")}`]
    ])("notices the new ID when the start script has a rule for it, as %s", async (_name, id, rule) => {
      const buildWith = async (used: number | string) =>
        editFiles(await renameSharedFile(build(), used), /^runtime/, (script) => script.replace("n.e=", `${rule};n.e=`))

      expect(findSame(await read(buildWith(7)), await read(buildWith(id)))).toEqual([])
    })

    it.each<[string, (script: string, rule: string) => string]>([
      ["a loader of its own", (script, rule) => script.replace("n.e=", `n.f.more=${rule};n.e=`)],
      ["a loader with a name in quotes", (script, rule) => script.replace("n.e=", `n.f["more"]=${rule};n.e=`)],
      ["a loader with a name that it works out", (script, rule) => script.replace("n.e=", `n.f[n.p]=${rule};n.e=`)],
      ["another name for the loaders", (script, rule) => script.replace("n.e=", `var l=n.f;l.more=${rule};n.e=`)],
      ["a known loader twice", (script, rule) => script.replace("n.e=", `n.f.j=()=>{};n.f.j=${rule};n.e=`)],
      ["something before it loads a file", (script, rule) => `${script};var l=n.e;n.e=e=>((${rule})(e),l(e))`],
      [
        "loaders in another place",
        (script, rule) => script.replaceAll("n.f", "n.q").replace("n.e=", `n.q.j=${rule};n.e=`)
      ],
      ["another way to load a file", (script, rule) => script.replace("n.e=", `n.q=${rule};n.a=`)]
    ])("notices the new ID when the start script has %s", async (_name, edit) => {
      const buildWith = async (id: number) =>
        editFiles(await renameSharedFile(build(), id), /^runtime/, (script) =>
          edit(script, "e=>{e<8&&n('./src/label.js')}")
        )

      expect(findSame(await read(buildWith(7)), await read(buildWith(9)))).toEqual([])
    })

    it("notices the new ID when only the start script writes it without an escape", async () => {
      const buildWith = async (id: number | string) => {
        const buildDir = await editFiles(await renameSharedFile(build(), id), /^(?!runtime).*\.js$/, (script) =>
          script.replaceAll('"über"', '"\\xfcber"')
        )

        return editFiles(buildDir, /^runtime/, (script) =>
          script.replace("n.e=", `n.f.consumes=e=>{"über"===e&&n("./src/label.js")};n.e=`)
        )
      }

      expect(findSame(await read(buildWith(7)), await read(buildWith("über")))).toEqual([])
    })

    it("notices the new ID when two files have it", async () => {
      const buildWith = async (id: number) => {
        const buildDir = await renameSharedFile(build(), id)
        const name = (await readdir(buildDir)).find((file) => /^shared\..*\.js$/.test(file))!
        await writeFile(path.join(buildDir, "old.js"), await readFile(path.join(buildDir, name), "utf8"))

        return buildDir
      }

      expect(findSame(await read(buildWith(7)), await read(buildWith(9)))).toEqual([])
    })

    /** Adds a file like the shared one, with an ID of its own, and lets the button's story load one of the two. */
    const buildWithOther = async (used: "shared" | "other", edit = (script: string) => script) => {
      const buildDir = await build()
      const name = (await readdir(buildDir)).find((file) => /^shared\..*\.js$/.test(file))!
      const other = edit(await readFile(path.join(buildDir, name), "utf8")).replace("shared", "other")
      await writeFile(path.join(buildDir, name.replace("shared", "other")), other)

      return editFiles(buildDir, /^main/, (main) =>
        main.replaceAll(/(?<="\.\/src\/button\.stories\.ts",)\["shared"/g, `["${used}"`)
      )
    }

    it("changes no story when one of them gets another file that does the same", async () => {
      const before = await read(buildWithOther("shared"))
      const after = await read(buildWithOther("other"))

      expect(findSame(before, after)).toEqual(["button", "card", "menu"])
    })

    it("notices the new ID when it doesn't recognize the start script", async () => {
      const buildWith = async (used: "shared" | "other") =>
        editFiles(await buildWithOther(used), /^runtime/, (script) =>
          script.replaceAll("self.webpackChunkfake", `self["webpackChunk"+"fake"]`)
        )

      expect(findSame(await read(buildWith("shared")), await read(buildWith("other")))).toEqual(["card", "menu"])
    })

    it.each<[string, (script: string) => string]>([
      ["runs something", (script) => script.replace("}]);", "},n=>n('./src/label.js')]);")],
      ["has another version of a module", (script) => script.replace("exports=1", "exports=2")],
      ["has one module less", (script) => script.replace(/"\.\/src\/items\.js".*?\},/, "")]
    ])("notices that a story gets another file when that one %s", async (_name, edit) => {
      const before = await read(buildWithOther("shared", edit))
      const after = await read(buildWithOther("other", edit))

      expect(findSame(before, after)).toEqual(["card", "menu"])
    })

    it("notices another order of the same style sheets", async () => {
      const buildWith = async (files: string) =>
        editFiles(await build({}, { styles: { menu: "h1{color:red}", shared: "h1{color:blue}" } }), /^main/, (main) =>
          main.replaceAll(/(?<="\.\/src\/button\.stories\.ts",)\["shared"/g, files)
        )

      const before = await read(buildWith(`["menu","shared"`))
      const after = await read(buildWith(`["shared","menu"`))

      expect(findSame(before, after)).toEqual(["card", "menu"])
    })
  })

  describe("with a file that the bundler left behind", () => {
    const LEFTOVER = {
      "gone.js": `(self.webpackChunkfake=self.webpackChunkfake||[]).push([["gone"],{"./src/gone.js"(e,t,n){e.exports="Gone"}}]);`
    }

    const buildWith = (button: string, files = LEFTOVER) =>
      build({ button: `load('./src/size.js');${button}` }, { files })

    const CANNOT_TELL = "Refracto can’t tell which stories use ./src/gone.js"

    it("reads the build when that file includes a smaller one", async () => {
      const files = { "gone.js": LEFTOVER["gone.js"].replace('[["gone"]', '[["gone","shared"]') }

      expect(await readReason(build({}, { files }))).toBeNull()
    })

    it("reads the build, and a change to that file changes no story", async () => {
      const before = await read(build({}, { files: LEFTOVER }))
      const after = await read(build({}, { files: { "gone.js": LEFTOVER["gone.js"].replace("Gone", "Still gone") } }))

      expect(findSame(before, after)).toEqual(["button", "card", "menu"])
      expect(before.expects("card", "gone.js")).toBe(false)
    })

    it.each<[string, string]>([
      ["loads it", `load.e("gone").then(draw)`],
      ["loads it, among others", `Promise.all([load.e("shared"),load.e("gone")]).then(draw)`],
      ["gives its address to a web worker", `new Worker(new URL(load.p+load.u("gone"),load.b))`],
      ["works out what to load", `load.e(draw.file).then(draw)`],
      ["works out what to load from a part of the ID", `load.e("go"+draw.ending).then(draw)`],
      ["loads all files of a list", `Promise.all(draw.files.map(load.e)).then(draw)`],
      ["works out the address of a file", `new Worker(load.u(draw.file))`]
    ])("doesn't guess when a story %s", async (_name, button) => {
      expect(await readReason(buildWith(button))).toBe(CANNOT_TELL)
    })

    it.each<[string, (start: string) => string, end?: string]>([
      ["a function in brackets", (start) => `:(${start}=>{`, "})"],
      ["a function with a name", (start) => `:function story${start}{`],
      ["a function that something else changes first", (start) => `:draw(${start}=>{`, "})"],
      ["a function with a value for what is missing", () => ":(e,t,n=self.n)=>{"],
      ["a function that takes the loader apart", () => ":(e,t,{e:o,...n})=>{n.e=o;"]
    ])("doesn't guess when a story works out what to load in %s", async (_name, write, end = "}") => {
      const buildDir = await buildWith("load.e(draw.file).then(draw)")

      await editFiles(buildDir, /^button/, (script) =>
        script.replace("(e,t,n){", write("(e,t,n)")).replace(/\}\}\]\);$/, `${end}}]);`)
      )

      expect(await readReason(buildDir)).toBe(CANNOT_TELL)
    })

    it("doesn't guess when a story works out what to load in a build that isn't minified", async () => {
      const button = "load('./src/size.js');load.e(draw.file).then(draw)"

      expect(await readReason(build({ button }, { files: LEFTOVER, isSpacedOut: true }))).toBe(CANNOT_TELL)
      expect(await readReason(build({}, { files: LEFTOVER, isSpacedOut: true }))).toBeNull()
    })

    it.each<[string, string, (script: string) => string]>([
      ["something of the app has a method with that name", "draw.e(draw.file)", (script) => script],
      ["a module can't load anything", "draw.e(draw.file)", (script) => script.replace("(e,t,n){", ":(e,t)=>{")],
      ["a module only gets itself", "draw.e(draw.file)", (script) => script.replace("(e,t,n){", ":e=>{")]
    ])("reads the build when %s", async (_name, code, edit) => {
      const size = `module.exports=1;${code}`
      const buildDir = await build({}, { files: LEFTOVER, modules: { "./src/size.js": size } })

      await editFiles(buildDir, /^shared/, (script) =>
        script.replace(/(?<="\.\/src\/size\.js")[^]*/, (module) => edit(module))
      )

      expect(await readReason(buildDir)).toBeNull()
    })

    it.each<[string, RegExp, (script: string) => string]>([
      ["loads it at the start", /^main/, (script) => script.replace('0,["shared"]', '0,["shared","gone"]')],
      ["loads it early", /^runtime/, (script) => `${script};var early={shared:["gone"]}`],
      ["has it in the line of a story", /^main/, (script) => script.replaceAll('["shared","card"]', '["gone","card"]')],
      ["has it in other quotes", /^runtime/, (script) => `/"/.test("");var early={shared:['gone']};${script}`],
      ["names it", /^iframe/, (page) => `${page}<script src="gone.js"></script>`]
    ])("doesn't guess when the page %s", async (_name, files, edit) => {
      expect(await readReason(editFiles(await build({}, { files: LEFTOVER }), files, edit))).toBe(CANNOT_TELL)
    })

    it("doesn't guess when something loads it by a number that is written in another way", async () => {
      const files = { "gone.js": LEFTOVER["gone.js"].replace('[["gone"]', "[[1e3]") }

      expect(await readReason(buildWith("load.e(999).then(draw)", files))).toBeNull()
      expect(await readReason(buildWith("load.e(1000).then(draw)", files))).toBe(CANNOT_TELL)

      const loadsEarly = editFiles(await build({}, { files }), /^runtime/, (script) => `${script};var early={7:[1000]}`)
      expect(await readReason(loadsEarly)).toBe(CANNOT_TELL)
    })

    it("doesn't guess when a module is also in a file that something loads", async () => {
      const both = '"./src/size.js":(e,t,n)=>{e.exports=1},"./src/lost.js"(e,t,n){e.exports=2}'

      const buildDir = await editFiles(await build({}, { files: LEFTOVER }), /^(?:gone|shared)/, (script) =>
        script.replace("{", `{${both},`)
      )

      expect(await readReason(buildDir)).toBe("Refracto can’t tell which stories use ./src/lost.js")
    })
  })

  it("finds a module whose name is a whole picture", async () => {
    const picture = `data:image/svg+xml;base64,${"PHN2Zz4".repeat(2000)}`
    const button = `draw(load("${picture}"),load('./src/size.js'))`
    const before = await read(build({ button }, { modules: { [picture]: "module.exports='a.svg'" } }))
    const after = await read(build({ button }, { modules: { [picture]: "module.exports='b.svg'" } }))

    expect(findSame(before, after)).toEqual(["card", "menu"])
  })

  it("doesn't guess when the page can show other stories", async () => {
    const list = String.raw`"./src lazy recursive stories$"(e,t,n){var o={"./menu.stories.ts":["./src/menu.stories.ts",["menu"]]};e.exports=o}`
    const preview = `load("./src lazy recursive stories$")`
    const buildDir = await build({}, { preview })
    await editFiles(buildDir, /^main/, (script) => script.replace(`,{"./entry.js"`, `,{${list},"./entry.js"`))

    expect(await readReason(buildDir)).toBe("something that all stories load can show other stories")
  })

  it.each([
    ["twice in the same module", (list: string) => `load(${list})("./menu.stories.ts")`],
    ["for more than one story", (list: string) => `var stories=load(${list});stories("./menu.stories.ts")`]
  ])("doesn't guess when the page uses its own list %s", async (_name, write) => {
    const list = String.raw`"./src lazy recursive ^\\.\\/.*$"`

    expect(await readReason(build({}, { preview: write(list) }))).toBe(
      "something that all stories load can show other stories"
    )
  })

  it("doesn't guess when the page keeps its only list", async () => {
    const buildDir = await editFiles(await build(), /^main/, (script) =>
      script.replace(
        /await (n\("[^"]*"\))\("\.\/"\+id/,
        (_call, list) => `(o=>(o("./menu.stories.ts"),o))(${list})("./"+id`
      )
    )

    expect(await readReason(buildDir)).toBe("something that all stories load can show other stories")
  })

  it("expects no story to start a web worker that shares modules with the page", async () => {
    const worker = `var l=self.webpackChunkfake=self.webpackChunkfake||[];importScripts("shared.js")`
    const { covers, expects } = await read(build({}, { files: { "worker.js": worker } }))

    expect([covers("worker.js"), expects("card", "worker.js")]).toEqual([true, false])
  })

  it("notices a new style that it can't connect to a story", async () => {
    const before = await read(build())
    const after = await read(build({}, { files: { "card.css": "h1{color:red}" } }))

    expect(findSame(before, after)).toEqual([])
  })

  it("notices a change to code after text that looks like a link to a source map", async () => {
    const withSize = (size: string) =>
      read(build({}, { modules: { "./src/size.js": `var a="//# sourceMappingURL=";module.exports="${size}"` } }))

    expect(findSame(await withSize("small"), await withSize("large"))).toEqual(["card", "menu"])
  })

  it.each<[string, (color: string) => string]>([
    ["another object", (color) => `var t={};t.h=()=>"${color}"`],
    ["the names of other scripts", (color) => `var t={};t.u=e=>"/${color}/"+e+".js"`],
    ["an object with the same name", (color) => `(n=>{n.u=e=>"${color}"})({})`]
  ])("notices a change to code of the app in the script that starts the page: %s", async (_name, write) => {
    const withColor = async (color: string) =>
      editFiles(await build(), /^runtime/, (script) => `${write(color)};${script}`)

    expect(findSame(await read(withColor("fade")), await read(withColor("beef")))).toEqual([])
  })

  it("reads names with letters that the bundler wrote as numbers", async () => {
    const withName = async (text: string) =>
      editFiles(
        await build(
          { card: "draw(load('./src/über.js'))" },
          { modules: { "./src/über.js": `module.exports='${text}'` } }
        ),
        /^card/,
        (script) => script.replace("ü", String.raw`\xfc`)
      )

    expect(findSame(await read(withName("one")), await read(withName("two")))).toEqual(["button", "menu"])
  })

  it("notices a change to text in a style sheet that looks like a comment", async () => {
    const withText = (text: string) => build({}, { styles: { button: `h1:after{content:"/*# ${text} */"}` } })

    expect(findSame(await read(withText("one")), await read(withText("two")))).toEqual(["card", "menu"])
  })

  it("notices a change that another story gets from a file with quotes in its name", async () => {
    const withQuotes = (text: string) =>
      build(
        {
          card: `draw(load("./src/What's new.js"))`,
          menu: `load('./src/items.js');draw(load('./font.js?{"family":"Inter"}'))`
        },
        { modules: { "./src/What's new.js": `module.exports='${text}'`, './font.js?{\\"family\\":\\"Inter\\"}': text } }
      )

    expect(findSame(await read(withQuotes("one")), await read(withQuotes("two")))).toEqual(["button"])
  })

  it.each<[string, (color: string) => Promise<string>]>([
    [
      "a script that the page loads itself",
      async (color) =>
        editFiles(
          await build({}, { files: { "theme.js": `var ${color}="#111"` } }),
          /^iframe\.html$/,
          (page) => `${page}<script src="./theme.js"></script>`
        )
    ],
    [
      "code before the modules of a file",
      async (color) => editFiles(await build(), /^main/, (script) => `window.color="${color}",${script}`)
    ]
  ])("never leaves out a story after a change to %s", async (_name, buildWith) => {
    const before = await buildWith("fg")
    const after = await buildWith("bg")
    const isNoticed = (await readReason(after)) !== null || findSame(await read(before), await read(after)).length === 0

    expect(isNoticed).toBe(true)
  })

  it("isn't confused by a bundle that was only copied", async () => {
    const files = { "chart.js": COPIED_BUNDLE }
    const before = await read(build({}, { files }))
    const after = await read(build({ card: "draw('Bigger card')" }, { files }))

    expect(findSame(before, after)).toEqual(["button", "menu"])
  })

  it("reads a data file with more words than a function can take at once", async () => {
    const words = `module.exports={"data":[${'"rain",'.repeat(200_000)}3]}`

    expect(await readReason(build({}, { modules: { "./src/size.js": words } }))).toBeNull()
  })

  it("reads a long table with a name that it doesn't expect", async () => {
    const styles = Object.fromEntries(Array.from({ length: 40 }, (_, index) => [String(index + 10), "h1{color:red}"]))
    const buildDir = await build({}, { styles: { ...styles, über: "h1{color:red}" } })

    await editFiles(buildDir, /^runtime/, (script) => script.replaceAll(/"(\d\d|über)":1/g, "$1:1"))

    expect(await readReason(buildDir)).toBeNull()
  })

  it("expects a story to ask for a file only if it has one of the story's modules", async () => {
    const buildDir = await build({}, { styles: { card: "h1{color:red}" }, files: { "logo.svg": "" } })
    const { covers, expects } = await read(buildDir)
    const names = await readdir(buildDir)

    const files = ["card", "menu", "shared", "main", "runtime"].map((name) =>
      names.find((file) => file.startsWith(name))!
    )

    const style = names.find((file) => file.endsWith(".css"))!

    expect(files.filter((file) => expects("card", file))).toEqual(files.filter((file) => !file.startsWith("menu")))
    expect([expects("card", style), expects("button", style), expects("button", "logo.svg")]).toEqual([
      true,
      false,
      true
    ])
    expect([...files, style, "logo.svg"].filter((file) => !covers(file))).toEqual(["logo.svg"])
  })

  it.each<[string, (buildDir: string) => Promise<string> | string]>([
    ["with short names", (buildDir) => buildDir],
    [
      "with another global name",
      (buildDir) => editFiles(buildDir, /\.js$/, (script) => script.replaceAll("webpackChunkfake", "mine"))
    ],
    [
      "that makes sure of its global first",
      (buildDir) =>
        editFiles(buildDir, /\.js$/, (script) =>
          script.replace(/^\(self\.(\w+)=.*?\)\.push/, "(Array.isArray(self.$1)?self.$1:self.$1=[]).push")
        )
    ],
    [
      "for newer browsers",
      (buildDir) =>
        editFiles(buildDir, /\.js$/, (script) => script.replace(/self\.(\w+)=self\.\1\|\|\[\]/, "self.$1||=[]"))
    ],
    [
      "for newer browsers that isn't minified",
      (buildDir) =>
        editFiles(buildDir, /\.js$/, (script) => script.replace(/self\.(\w+)=self\.\1\|\|\[\]/, 'self["$1"] ||= []'))
    ],
    [
      "with functions for modules",
      (buildDir) =>
        editFiles(buildDir, /\.js$/, (script) => script.replaceAll(/("\.\/[^"]+")\((e,t,n)\)\{/g, "$1:function($2){"))
    ],
    [
      "with licenses and source maps",
      (buildDir) =>
        editFiles(
          buildDir,
          /\.js$/,
          (script) => `/*! License of ${hash(script)} */\n${script}\n//# sourceMappingURL=${hash(script)}.map`
        )
    ],
    [
      "with numbers for its files",
      (buildDir) =>
        editFiles(buildDir, /\.js$/, (script) =>
          script.replaceAll(/"shared"(?=[\],])/g, "7").replaceAll(/"card"(?=\])/g, "12")
        )
    ]
  ])("reads a build %s", async (_name, edit) => {
    const before = await read(edit(await build()))
    const after = await read(edit(await build({}, { modules: { "./src/label.js": "module.exports='New card'" } })))

    expect(findSame(before, after)).toEqual(["button"])
  })

  it("reads a build that isn't minified", async () => {
    const isSpacedOut = true
    const before = await read(build({}, { isSpacedOut }))
    const after = await read(build({}, { isSpacedOut, modules: { "./src/label.js": "module.exports='New card'" } }))

    expect(findSame(before, after)).toEqual(["button"])
  })

  const shorten = (id: string) => String(Number.parseInt(hash(id).slice(0, 4), 16))

  it.each<[string, (script: string) => string, string]>([
    [
      "numbers for modules",
      (script) => script.replaceAll(/"\.\/src\/[^"]+"/g, shorten),
      "have numbers instead of names"
    ],
    [
      "hashes for modules",
      (script) => script.replaceAll(/"(\.\/src\/[^"]+)"/g, (_name, id: string) => `"${hash(id)}"`),
      "can’t find ./src/button.stories.ts"
    ],
    [
      "short names for all modules but the stories",
      (script) =>
        script.replaceAll(/(["'])(\.\/src\/[^"'.]+\.js)\1/g, (_name, _quote, id: string) => `"m${shorten(id)}"`),
      ""
    ],
    [
      "numbers for modules, but only where they are used",
      (script) =>
        script.replaceAll(/\((["'])(\.\/src\/[^"'.]+\.js)\1\)/g, (_call, _quote, id: string) => `(${shorten(id)})`),
      "can’t tell which stories use ./src/"
    ],
    [
      "code in strings",
      (script) =>
        script.replaceAll(
          /(\(e,t,n\)\{)(.*?)\}(?=[,}])/gs,
          (_module, start: string, code: string) => `${start}eval(${JSON.stringify(code)})}`
        ),
      "built for development"
    ],
    ["another way to add modules", (script) => script.replaceAll(".push([[", ".add([["), "doesn’t recognize"],
    [
      "objects in place of lists",
      (script) => script.replace(/\.push\(\[(\[[^\]]*\]),\{/, ".push({ids:$1,modules:{"),
      "doesn’t recognize"
    ],
    ["a map of modules", (script) => script.replace(/(\.push\(\[\[[^\]]*\],)\{/, "$1new Map({"), "doesn’t recognize"],
    [
      "module scripts",
      (script) => script.replace(/^\(self.*?\.push\(\[(\[[^\]]*\]),/, "export const ids=$1;export const modules=("),
      "doesn’t recognize"
    ],
    ["a file that ends too early", (script) => script.slice(0, -20), "can’t read "]
  ])("never misses the changed story when it finds %s", async (_name, edit, expected) => {
    const editAll = async (buildDir: string) => editFiles(buildDir, /^(?!runtime).*\.js$/, edit)
    const before = await editAll(await build())
    const after = await editAll(await build({}, { modules: { "./src/label.js": "module.exports='New card'" } }))
    const reason = await readReason(after)
    const isNoticed = reason !== null || !findSame(await read(before), await read(after)).includes("card")

    expect(isNoticed).toBe(true)
    expect(reason ?? "").toContain(expected)
  })

  it.each<[string, (script: string) => string]>([
    ["another function that loads files", (script) => script.replaceAll(".e)", ".loadFile)")],
    [
      "another list of stories",
      (script) => script.replaceAll(/:\[("\.\/src\/[^"]+"),(\[[^\]]*\])\]/g, ":{module:$1,files:$2}")
    ]
  ])("never misses the changed story when it finds %s", async (_name, edit) => {
    const before = await editFiles(await build(), /^main/, edit)

    const after = await editFiles(
      await build({}, { modules: { "./src/label.js": "module.exports='New card'" } }),
      /^main/,
      edit
    )

    expect(findSame(await read(before), await read(after))).not.toContain("card")
  })
})

it("says so when it doesn't recognize the files at all", async () => {
  expect(await readReason(createFakeStorybook(stories))).toBe(
    "Refracto doesn’t recognize the finished files of this Storybook"
  )
})

it("gives a reason instead of an error when it can't read a file", async () => {
  const buildDir = await editFiles(await createFakeViteStorybook(stories), /^index\.json$/, (index) => index.slice(1))

  expect(await readReason(buildDir)).toMatch(/^reading the finished files failed \(.*JSON.*\)$/)
})

/*
 * The source of these changes has no import that leads from the story to the changed file, or none that a list of imports
 * would have. The finished files show all of them.
 */
describe.each<[string, (look: Look) => Promise<string>]>([
  [
    "a build with a file for each story file",
    async ({ color = "red", picture = "sun", value = "navy", theme = "light" }) => {
      const pictureFile = `sky-${hash(picture)}.png`
      const style = `h1{color:${color};background:url(./${pictureFile})}`
      const card = `import "./card-${hash(style)}.css"`

      const buildDir = await createFakeViteStorybook(
        { ...stories, card, menu: `draw("${value}")` },
        {
          files: {
            [`assets/${pictureFile}`]: picture,
            [`assets/card-${hash(style)}.css`]: style,
            [`assets/iframe-${hash(theme)}.css`]: theme
          }
        }
      )

      return editFiles(buildDir, /iframe\.html$/, (page) => `${page}<link href="./assets/iframe-${hash(theme)}.css">`)
    }
  ],
  [
    "a build with many modules in one file",
    async ({ color = "red", picture = "sun", value = "navy", theme = "light" }) => {
      const pictureFile = `static/sky.${hash(picture)}.png`

      const buildDir = await createFakeModuleStorybook(
        { ...stories, menu: `draw("${value}")` },
        {
          styles: { card: `h1{color:${color};background:url(${pictureFile})}` },
          files: { [pictureFile]: picture, [`main.${hash(theme)}.css`]: theme }
        }
      )

      return editFiles(buildDir, /iframe\.html$/, (page) => `${page}<link href="main.${hash(theme)}.css">`)
    }
  ]
])("changes without an import in %s", (_name, build) => {
  it.each<[string, Look, string[]]>([
    ["a file that Sass or `@import` puts into a style", { color: "blue" }, ["button", "menu"]],
    ["a picture in a style", { picture: "moon" }, ["button", "menu"]],
    ["a value from the environment", { value: "teal" }, ["button", "card"]],
    ["the theme of Tailwind, which makes one style for all stories", { theme: "dark" }, []]
  ])("finds the stories that show %s", async (_change, look, same) => {
    const before = await read(build({}))

    expect(findSame(before, await read(build({})))).toEqual(["button", "card", "menu"])
    expect(findSame(before, await read(build(look)))).toEqual(same)
  })
})
