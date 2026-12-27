import { readdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { describe, expect, it } from "vite-plus/test"
import { createFakeModuleStorybook } from "../../../fixtures/fakeModuleStorybook.ts"
import { editFiles, findSame, readFingerprints, readReason, THREE_STORIES } from "../../../fixtures/fingerprints.ts"
import { hashBytes } from "../../../hash.ts"

const hash = (text: string) => hashBytes(text).slice(0, 8)

// What every format has to do is in `takeApart.test.ts`.
describe("a build with many modules in one file", () => {
  const withLabels = { ...THREE_STORIES, card: "draw(load('./src/label.js'))", menu: "draw(load('./src/items.js'))" }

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

  it("changes every story that uses a changed module, directly or through another one", async () => {
    const before = await readFingerprints(build())
    const after = await readFingerprints(build({}, { modules: { "./src/label.js": "module.exports='New card'" } }))

    // The button's module is in the same file as the changed one.
    expect(findSame(before, after)).toEqual(["button"])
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
    const before = await readFingerprints(build({ button: `load('./src/size.js');${write("card")}` }))
    const after = await readFingerprints(build({ button: `load('./src/size.js');${write("menu")}` }))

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

    expect(findSame(await readFingerprints(withType(7)), await readFingerprints(withType(9)))).toEqual([
      "button",
      "menu"
    ])
  })

  it("notices a change to a story that another one gets from the list", async () => {
    const card = String.raw`load("./src lazy recursive ^\\.\\/.*$")("./menu.stories.ts")`
    const before = await readFingerprints(build({ card }))
    const after = await readFingerprints(build({ card, menu: "draw('Bigger menu',load('./src/items.js'))" }))

    expect(findSame(before, after)).toEqual(["button"])
    expect(after.shared).toBe(before.shared)
  })

  it.each([
    `load.e("dialog").then(load.bind(load,"./src/size.js"))`,
    `load.e("dialog","high").then(load.bind(load,"./src/size.js"))`,
    `load.e(/*! import() */ "dialog").then(()=>load("./src/size.js"))`,
    `load.e(1e3).then(()=>load("./src/size.js"))`
  ])("notices a new style of what a story loads later with %s", async (card) => {
    const before = await readFingerprints(build({ card }))

    const after = await readFingerprints(
      build({ card }, { styles: { dialog: "h1{color:red}", 1000: "h1{color:red}" } })
    )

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

    const before = await readFingerprints(buildWith(`["menu","button"]`))
    const after = await readFingerprints(buildWith(`["shared","button"]`))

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
      expect(
        findSame(await readFingerprints(buildTwins("shared")), await readFingerprints(buildTwins("twin")))
      ).toEqual(["button", "card", "menu"])
    })

    it("changes no story when one of them gets the other file, and the files have numbers", async () => {
      const before = await readFingerprints(useNumbers(buildTwins("shared")))
      const after = await readFingerprints(useNumbers(buildTwins("twin")))

      expect(findSame(before, after)).toEqual(["button", "card", "menu"])
    })

    it("changes no story when the second file appears", async () => {
      const before = await readFingerprints(useNumbers(build()))
      const after = await readFingerprints(useNumbers(buildTwins("shared")))

      expect(findSame(before, after)).toEqual(["button", "card", "menu"])
    })

    it("notices that a story gets an ID without a file of its own", async () => {
      const buildWithout = async (used: "shared" | "twin") => {
        const buildDir = await buildTwins(used)
        const twin = (await readdir(buildDir)).find((file) => file.startsWith("twin"))!
        await rm(path.join(buildDir, twin))

        return buildDir
      }

      expect(
        findSame(await readFingerprints(buildWithout("shared")), await readFingerprints(buildWithout("twin")))
      ).toEqual(["card", "menu"])
    })

    it.each<[string, Parameters<typeof buildTwins>[1]]>([
      ["has a style", { styles: { twin: "h1{color:red}" } }],
      ["has another style", { styles: { shared: "h1{color:red}", twin: "h1{color:blue}" } }],
      ["runs something", { edit: (script) => script.replace("}]);", "},n=>n('./src/label.js')]);") }],
      ["has another version of a module", { edit: (script) => script.replace("exports=1", "exports=2") }]
    ])("notices that a story gets the other file when that one %s", async (_name, options) => {
      const before = await readFingerprints(buildTwins("shared", options))
      const after = await readFingerprints(buildTwins("twin", options))

      expect(findSame(before, after)).not.toContain("button")
    })

    it.each<[string, (script: string) => string]>([
      ["the only name of a style", (script) => script.replace(/n\.miniCssF=.*/, `n.miniCssF=e=>"theme.css";`)],
      ["the same name for all of them", (script) => script.replace(/n\.miniCssF=.*/, `n.miniCssF=e=>e+".css";`)]
    ])("notices that a story gets a style with the other file, with %s", async (_name, edit) => {
      const options = { styles: { twin: "h1{color:red}" } }
      const before = await readFingerprints(editFiles(await buildTwins("shared", options), /^runtime/, edit))
      const after = await readFingerprints(editFiles(await buildTwins("twin", options), /^runtime/, edit))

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
      const before = await readFingerprints(renameSharedFile(build({}, options), 7))
      const after = await readFingerprints(renameSharedFile(build({}, options), 9))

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

      expect(findSame(await readFingerprints(buildWith(7)), await readFingerprints(buildWith(id)))).toEqual([])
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

      expect(findSame(await readFingerprints(buildWith(7)), await readFingerprints(buildWith(9)))).toEqual([])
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

      expect(findSame(await readFingerprints(buildWith(7)), await readFingerprints(buildWith("über")))).toEqual([])
    })

    it("notices the new ID when two files have it", async () => {
      const buildWith = async (id: number) => {
        const buildDir = await renameSharedFile(build(), id)
        const name = (await readdir(buildDir)).find((file) => /^shared\..*\.js$/.test(file))!
        await writeFile(path.join(buildDir, "old.js"), await readFile(path.join(buildDir, name), "utf8"))

        return buildDir
      }

      expect(findSame(await readFingerprints(buildWith(7)), await readFingerprints(buildWith(9)))).toEqual([])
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
      const before = await readFingerprints(buildWithOther("shared"))
      const after = await readFingerprints(buildWithOther("other"))

      expect(findSame(before, after)).toEqual(["button", "card", "menu"])
    })

    it("notices the new ID when it doesn't recognize the start script", async () => {
      const buildWith = async (used: "shared" | "other") =>
        editFiles(await buildWithOther(used), /^runtime/, (script) =>
          script.replaceAll("self.webpackChunkfake", `self["webpackChunk"+"fake"]`)
        )

      expect(findSame(await readFingerprints(buildWith("shared")), await readFingerprints(buildWith("other")))).toEqual(
        ["card", "menu"]
      )
    })

    it.each<[string, (script: string) => string]>([
      ["runs something", (script) => script.replace("}]);", "},n=>n('./src/label.js')]);")],
      ["has another version of a module", (script) => script.replace("exports=1", "exports=2")],
      ["has one module less", (script) => script.replace(/"\.\/src\/items\.js".*?\},/, "")]
    ])("notices that a story gets another file when that one %s", async (_name, edit) => {
      const before = await readFingerprints(buildWithOther("shared", edit))
      const after = await readFingerprints(buildWithOther("other", edit))

      expect(findSame(before, after)).toEqual(["card", "menu"])
    })

    it("notices another order of the same style sheets", async () => {
      const buildWith = async (files: string) =>
        editFiles(await build({}, { styles: { menu: "h1{color:red}", shared: "h1{color:blue}" } }), /^main/, (main) =>
          main.replaceAll(/(?<="\.\/src\/button\.stories\.ts",)\["shared"/g, files)
        )

      const before = await readFingerprints(buildWith(`["menu","shared"`))
      const after = await readFingerprints(buildWith(`["shared","menu"`))

      expect(findSame(before, after)).toEqual(["card", "menu"])
    })
  })

  describe("with a file that the bundler left behind", () => {
    const LEFTOVER = {
      "gone.js": `(self.webpackChunkfake=self.webpackChunkfake||[]).push([["gone"],{"./src/gone.js"(e,t,n){e.exports="Gone"}}]);`
    }

    const buildWith = (button: string, files = LEFTOVER) =>
      build({ button: `load('./src/size.js');${button}` }, { files })

    const CHANGED = { "gone.js": LEFTOVER["gone.js"].replace("Gone", "Still gone") }

    /** Finds the stories that a change to the file doesn't count for, and those that may load it. */
    const compareWith = async (buildWithFiles: (files: typeof LEFTOVER) => Promise<string>) => {
      const before = await readFingerprints(buildWithFiles(LEFTOVER))
      const after = await readFingerprints(buildWithFiles(CHANGED))

      return {
        same: findSame(before, after),
        mayLoad: ["button", "card", "menu"].filter((story) => before.expects(story, "gone.js"))
      }
    }

    const ONLY_FOR_BUTTON = { same: ["card", "menu"], mayLoad: ["button"] }
    const FOR_EVERY_STORY = { same: [], mayLoad: [] }

    it("reads the build when that file includes a smaller one", async () => {
      const files = { "gone.js": LEFTOVER["gone.js"].replace('[["gone"]', '[["gone","shared"]') }

      expect(await readReason(build({}, { files }))).toBeNull()
    })

    it("reads the build, and a change to that file changes no story", async () => {
      const before = await readFingerprints(build({}, { files: LEFTOVER }))
      const after = await readFingerprints(build({}, { files: CHANGED }))

      expect(findSame(before, after)).toEqual(["button", "card", "menu"])
      expect(before.expects("card", "gone.js")).toBe(false)
    })

    it.each<[string, string]>([
      ["loads it", `load.e("gone").then(draw)`],
      ["loads it, among others", `Promise.all([load.e("shared"),load.e("gone")]).then(draw)`],
      ["gives its address to a web worker", `new Worker(new URL(load.p+load.u("gone"),load.b))`]
    ])("counts it for every story when one %s", async (_name, button) => {
      expect(await compareWith((files) => buildWith(button, files))).toEqual(FOR_EVERY_STORY)
    })

    it.each<[string, string]>([
      ["works out what to load", `load.e(draw.file).then(draw)`],
      ["works out what to load from a part of the ID", `load.e("go"+draw.ending).then(draw)`],
      ["loads all files of a list", `Promise.all(draw.files.map(load.e)).then(draw)`],
      ["works out the address of a file", `new Worker(load.u(draw.file))`]
    ])("counts it for a story that %s", async (_name, button) => {
      expect(await compareWith((files) => buildWith(button, files))).toEqual(ONLY_FOR_BUTTON)
    })

    it.each<[string, (start: string) => string, end?: string]>([
      ["a function in brackets", (start) => `:(${start}=>{`, "})"],
      ["a function with a name", (start) => `:function story${start}{`],
      ["a function that something else changes first", (start) => `:draw(${start}=>{`, "})"],
      ["a function with a value for what is missing", () => ":(e,t,n=self.n)=>{"],
      ["a function that takes the loader apart", () => ":(e,t,{e:o,...n})=>{n.e=o;"]
    ])("counts it for a story that works out what to load in %s", async (_name, write, end = "}") => {
      const buildWithFiles = async (files: typeof LEFTOVER) =>
        editFiles(await buildWith("load.e(draw.file).then(draw)", files), /^button/, (script) =>
          script.replace("(e,t,n){", write("(e,t,n)")).replace(/\}\}\]\);$/, `${end}}]);`)
        )

      expect(await compareWith(buildWithFiles)).toEqual(ONLY_FOR_BUTTON)
    })

    it("counts it for a story that works out what to load in a build that isn't minified", async () => {
      const button = "load('./src/size.js');load.e(draw.file).then(draw)"

      expect(await compareWith((files) => build({ button }, { files, isSpacedOut: true }))).toEqual(ONLY_FOR_BUTTON)
      expect(await readReason(build({}, { files: LEFTOVER, isSpacedOut: true }))).toBeNull()
    })

    it("counts it for every story when one names it, even if another one works out what to load", async () => {
      const buildWithFiles = async (files: typeof LEFTOVER) =>
        editFiles(await buildWith("load.e(draw.file).then(draw)", files), /^card/, (script) =>
          script.replace("(e,t,n){", '(e,t,n){new Worker("gone.js");')
        )

      expect(await compareWith(buildWithFiles)).toEqual({ same: [], mayLoad: ["card"] })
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
    ])("counts it for every story when the page %s", async (_name, names, edit) => {
      const { same } = await compareWith(async (files) => editFiles(await build({}, { files }), names, edit))

      expect(same).toEqual([])
    })

    it.each<[string, string, string, string[]]>([
      ["loads another file", "load.e(999).then(draw)", "", ["button", "card", "menu"]],
      ["loads it", "load.e(1000).then(draw)", "", []],
      ["loads it early", "", ";var early={7:[1000]}", []]
    ])("compares numbers that are written in another way when something %s", async (_name, button, start, expected) => {
      const { same } = await compareWith(async (files) => {
        const numbered = { "gone.js": files["gone.js"].replace('[["gone"]', "[[1e3]") }

        return editFiles(await buildWith(button, numbered), /^runtime/, (script) => script + start)
      })

      expect(same).toEqual(expected)
    })

    it("counts a module for every story when it is also in a file that something loads", async () => {
      const buildBoth = async (value: number) =>
        editFiles(await build({}, { files: LEFTOVER }), /^(?:gone|shared)/, (script) =>
          script.replace("{", `{"./src/size.js":(e,t,n)=>{e.exports=1},"./src/lost.js"(e,t,n){e.exports=${value}},`)
        )

      const before = await readFingerprints(buildBoth(2))
      const after = await readFingerprints(buildBoth(3))

      expect(findSame(before, after)).toEqual([])
    })
  })

  describe("with a module that nothing uses anymore", () => {
    const LOST = { "./src/lost.js": "module.exports=load('./src/size.js')" }
    const buildWithLost = (changed = {}) => build({}, { modules: { ...LOST, ...changed } })

    it.each<[string, Record<string, string>, string[]]>([
      ["no story when it stays the same", {}, ["button", "card", "menu"]],
      ["every story when it changes", { "./src/lost.js": "module.exports=load('./src/size.js')+1" }, []],
      // Only the button is known to use this one. A story that uses the lost module without saying so would use it, too.
      ["every story when something that it uses changes", { "./src/size.js": "module.exports=2" }, []],
      ["only the stories that use another module", { "./src/label.js": "module.exports='New card'" }, ["button"]]
    ])("changes %s", async (_name, changed, expected) => {
      const before = await readFingerprints(buildWithLost())
      const after = await readFingerprints(buildWithLost(changed))

      expect(findSame(before, after)).toEqual(expected)
    })

    it("changes every story when it uses the list of stories, and one of them is imported in another way", async () => {
      const lost = String.raw`module.exports=load("./src lazy recursive ^\\.\\/.*$")`

      const withType = async (type: number) =>
        editFiles(await build({}, { modules: { "./src/lost.js": lost } }), /^main/, (script) =>
          script.replaceAll(/(?<=\["\.\/src\/card\.stories\.ts",)/g, `${type},`)
        )

      expect(findSame(await readFingerprints(withType(7)), await readFingerprints(withType(9)))).toEqual([])
    })

    it("changes every story when it loads the same files in another order", async () => {
      const files = { "theme.11111111.css": "a{color:red}", "theme.22222222.css": "a{color:blue}" }

      const withOrder = (...names: string[]) =>
        build({}, { files, modules: { "./src/lost.js": `module.exports=${JSON.stringify(names)}` } })

      const before = await readFingerprints(withOrder("theme.11111111.css", "theme.22222222.css"))
      const after = await readFingerprints(withOrder("theme.22222222.css", "theme.11111111.css"))

      expect(findSame(before, after)).toEqual([])
    })
  })

  describe("with a module that something names in an unknown way", () => {
    /** The menu uses one of the modules in a known way. The card uses both in the unknown one. */
    const buildBoth = async (names: string, edit: (script: string) => string = (script) => script) =>
      editFiles(
        await build(
          { card: `draw(${names}.map((name)=>load(name)))`, menu: "draw(load('./src/both.js'))" },
          { modules: { "./src/both.js": "module.exports='Both'", "./src/only.js": "module.exports='Only'" } }
        ),
        /^card/,
        edit
      )

    // Nothing shows that the card uses the first module as well, so a change to it would go unnoticed.
    it.each<[string, string, ((script: string) => string)?]>([
      ["as a part of a longer text", '"./src/both.js,./src/only.js".split(",")'],
      ["as a part of a longer text with escapes", String.raw`".\/src\/both.js,.\/src\/only\x2ejs".split(",")`],
      ["as a part of a longer text with a backslash", String.raw`"\n./src/both.js\n./src/only.js".split("\n")`],
      [
        "in a table beside the modules",
        "names",
        (script) => script.replace(/\]\);$/, `,()=>{names=["./src/both.js","./src/only.js"]}]);`)
      ]
    ])("doesn't guess when that is %s", async (_name, names, edit) => {
      expect(await readReason(buildBoth(names, edit))).toBe("Refracto can’t tell which stories use ./src/only.js")
    })

    it("doesn't guess when a letter in the name has an escape", async () => {
      const buildDir = build(
        { card: String.raw`draw("./src/m\u00fc.js,./src/b.js".split(","))` },
        { modules: { "./src/mü.js": "module.exports=1" } }
      )

      expect(await readReason(buildDir)).toBe("Refracto can’t tell which stories use ./src/mü.js")
    })

    it("reads the build when only a module that nothing uses names it", async () => {
      const modules = { "./src/lost.js": "draw('./src/only.js,')", "./src/only.js": "module.exports=1" }

      expect(await readReason(build({}, { modules }))).toBeNull()
    })
  })

  describe("with a list that nothing uses anymore", () => {
    const LIST = "./src/themes sync recursive"

    const writeList = (keys: string) =>
      `function empty(r){var n=new Error("Cannot find module '"+r+"'");throw n.code="MODULE_NOT_FOUND",n}empty.keys=${keys},empty.resolve=empty,empty.id="${LIST}",e.exports=empty`

    const buildWithList = (name: string, code: string) => build({}, { modules: { [name]: code } })

    it.each(["()=>[]", "() => ([])", "function() { return []; }"])(
      "reads the build when it is empty: %s",
      async (keys) => {
        const list = { [LIST]: writeList(keys) }
        const before = await readFingerprints(build({}, { modules: list }))

        const after = await readFingerprints(
          build({}, { modules: { ...list, "./src/label.js": "module.exports='New card'" } })
        )

        expect(findSame(before, after)).toEqual(["button"])
      }
    )

    it.each([
      ["it has files", LIST, "()=>Object.keys(files)"],
      ["it is a module of the app", "./src/themes.js", "()=>[]"]
    ])("counts a change to it for every story when %s", async (_name, name, keys) => {
      const before = await readFingerprints(buildWithList(name, writeList(keys)))
      const after = await readFingerprints(buildWithList(name, `${writeList(keys)};draw()`))

      expect(findSame(before, after)).toEqual([])
    })
  })

  it("finds a module whose name is a whole picture", async () => {
    const picture = `data:image/svg+xml;base64,${"PHN2Zz4".repeat(2000)}`
    const button = `draw(load("${picture}"),load('./src/size.js'))`
    const before = await readFingerprints(build({ button }, { modules: { [picture]: "module.exports='a.svg'" } }))
    const after = await readFingerprints(build({ button }, { modules: { [picture]: "module.exports='b.svg'" } }))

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
    const { covers, expects } = await readFingerprints(build({}, { files: { "worker.js": worker } }))

    expect([covers("worker.js"), expects("card", "worker.js")]).toEqual([true, false])
  })

  it("notices a new style that it can't connect to a story", async () => {
    const before = await readFingerprints(build())
    const after = await readFingerprints(build({}, { files: { "card.css": "h1{color:red}" } }))

    expect(findSame(before, after)).toEqual([])
  })

  it("notices a change to code after text that looks like a link to a source map", async () => {
    const withSize = (size: string) =>
      readFingerprints(
        build({}, { modules: { "./src/size.js": `var a="//# sourceMappingURL=";module.exports="${size}"` } })
      )

    expect(findSame(await withSize("small"), await withSize("large"))).toEqual(["card", "menu"])
  })

  it.each<[string, (color: string) => string]>([
    ["another object", (color) => `var t={};t.h=()=>"${color}"`],
    ["the names of other scripts", (color) => `var t={};t.u=e=>"/${color}/"+e+".js"`],
    ["an object with the same name", (color) => `(n=>{n.u=e=>"${color}"})({})`]
  ])("notices a change to code of the app in the script that starts the page: %s", async (_name, write) => {
    const withColor = async (color: string) =>
      editFiles(await build(), /^runtime/, (script) => `${write(color)};${script}`)

    expect(findSame(await readFingerprints(withColor("fade")), await readFingerprints(withColor("beef")))).toEqual([])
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

    expect(findSame(await readFingerprints(withName("one")), await readFingerprints(withName("two")))).toEqual([
      "button",
      "menu"
    ])
  })

  it("notices a change to text in a style sheet that looks like a comment", async () => {
    const withText = (text: string) => build({}, { styles: { button: `h1:after{content:"/*# ${text} */"}` } })

    expect(findSame(await readFingerprints(withText("one")), await readFingerprints(withText("two")))).toEqual([
      "card",
      "menu"
    ])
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

    expect(findSame(await readFingerprints(withQuotes("one")), await readFingerprints(withQuotes("two")))).toEqual([
      "button"
    ])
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

    const isNoticed =
      (await readReason(after)) !== null ||
      findSame(await readFingerprints(before), await readFingerprints(after)).length === 0

    expect(isNoticed).toBe(true)
  })

  it("reads a data file with more words than a function can take at once", async () => {
    const words = `module.exports={"data":[${'"rain",'.repeat(200_000)}3]}`

    expect(await readReason(build({}, { modules: { "./src/size.js": words } }))).toBeNull()
  })

  it("finds a module after a long line of quotes that never close", async () => {
    const story = (label: string) =>
      build(
        {},
        {
          modules: {
            "./src/size.js": `module.exports=/'${"\\\\'".repeat(100_000)}/;\nn("./src/deep.js")`,
            "./src/deep.js": `module.exports="${label}"`
          }
        }
      )

    const [before, after] = [await readFingerprints(await story("Old")), await readFingerprints(await story("New"))]

    expect(findSame(before, after)).not.toEqual(findSame(before, before))
  })

  it("reads a long table with a name that it doesn't expect", async () => {
    const styles = Object.fromEntries(Array.from({ length: 40 }, (_, index) => [String(index + 10), "h1{color:red}"]))
    const buildDir = await build({}, { styles: { ...styles, über: "h1{color:red}" } })

    await editFiles(buildDir, /^runtime/, (script) => script.replaceAll(/"(\d\d|über)":1/g, "$1:1"))

    expect(await readReason(buildDir)).toBeNull()
  })

  it("expects a story to ask for a file only if it has one of the story's modules", async () => {
    const buildDir = await build({}, { styles: { card: "h1{color:red}" }, files: { "logo.svg": "" } })
    const { covers, expects } = await readFingerprints(buildDir)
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
    const before = await readFingerprints(edit(await build()))

    const after = await readFingerprints(
      edit(await build({}, { modules: { "./src/label.js": "module.exports='New card'" } }))
    )

    expect(findSame(before, after)).toEqual(["button"])
  })

  it("reads a build that isn't minified", async () => {
    const isSpacedOut = true
    const before = await readFingerprints(build({}, { isSpacedOut }))

    const after = await readFingerprints(
      build({}, { isSpacedOut, modules: { "./src/label.js": "module.exports='New card'" } })
    )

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
      ""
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

    const isNoticed =
      reason !== null || !findSame(await readFingerprints(before), await readFingerprints(after)).includes("card")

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

    expect(findSame(await readFingerprints(before), await readFingerprints(after))).not.toContain("card")
  })
})
