import { hashBytes } from "../hash.ts"
import { createIndex, PAGE_SCRIPT, pageWith, writeBuild } from "./fakeStorybook.ts"

type Texts = Readonly<Record<string, string>>

interface ModuleStorybookOptions {
  /** Modules that a story gets with `load(name)`. All of them are in one file, and each one sets `module.exports`. */
  modules?: Texts
  /** The styles that the page loads for a story, by its ID. */
  styles?: Texts
  /** Added as they are. */
  files?: Texts
  /** Runs before every story. */
  preview?: string
  /** What `module`, `exports`, and `load` are called. A minifier picks other letters after each change. */
  names?: readonly [module: string, exports: string, load: string]
  /** Writes one statement to a line, with comments, like a build that isn't minified. */
  isSpacedOut?: boolean
}

const LONG_NAMES = ["__unused_webpack_module", "__webpack_exports__", "__webpack_require__"] as const
const STORY_LIST = String.raw`./src lazy recursive ^\\.\\/.*$`

/**
 * Writes a tiny stand-in for a Storybook that webpack or Rspack built. It works in a browser, too. Each story is a module
 * in a file of its own, and a list in the main file says which files a story needs.
 */
export async function createFakeModuleStorybook(
  stories: Texts,
  {
    modules = {},
    styles = {},
    files = {},
    preview = "",
    names = ["e", "t", "n"],
    isSpacedOut
  }: ModuleStorybookOptions = {}
): Promise<string> {
  const [module, exports, load] = isSpacedOut ? LONG_NAMES : names
  const written: Record<string, string> = {}

  const rename = (code: string) =>
    code
      .replaceAll(/(?<!\.)\bmodule\b/g, module)
      .replaceAll(/(?<!\.)\bexports\b/g, exports)
      .replaceAll(/(?<!\.)\bload\b/g, load)

  const writeModule = ([name, code]: readonly [string, string]) =>
    isSpacedOut
      ? `/***/ "${name}":\n/*!*** ${name} ***!*/\n/***/ ((${module}, ${exports}, ${load}) => {\n\n// This is ${name}\n${rename(code)}\n\n/***/ })`
      : `"${name}"(${module},${exports},${load}){${rename(code)}}`

  /** Adds a file with the hash of the content in its name, and returns the hash. */
  const addFile = (name: string, content: string, ending = "js") => {
    const hash = hashBytes(content).slice(0, 8)
    written[`${name}.${hash}.${ending}`] = content

    return hash
  }

  const addModules = (name: string, content: Texts, toRun = "") => {
    const list = Object.entries(content).map(writeModule)
    const start = isSpacedOut ? `[["${name}"],{\n\n` : `[["${name}"],{`

    return addFile(
      name,
      `(self.webpackChunkfake=self.webpackChunkfake||[]).push(${start}${list.join(isSpacedOut ? ",\n\n" : ",")}${isSpacedOut ? "\n\n" : ""}}${toRun}]);`
    )
  }

  const scriptHashes = Object.fromEntries([
    ["shared", addModules("shared", modules)],
    ...Object.entries(stories).map(([id, script]) => [
      id,
      addModules(id, { [`./src/${id}.stories.ts`]: `exports.default=async()=>{${script}\n}` })
    ])
  ])

  const styleHashes = Object.fromEntries(Object.entries(styles).map(([id, style]) => [id, addFile(id, style, "css")]))

  const lines = Object.entries(stories).map(([id, script]) => {
    const files = [...(/\bload\(/.test(script) ? ["shared"] : []), id]

    return `"./${id}.stories.ts":["./src/${id}.stories.ts",${JSON.stringify(files)}]`
  })

  const main = addModules(
    "main",
    {
      "./entry.js": `${preview};show(async()=>(await load("${STORY_LIST}")("./"+id+".stories.ts")).default())`,
      [STORY_LIST]: `var o={${lines.join(",")}};module.exports=(id)=>Promise.all(o[id][1].map(load.e)).then(()=>load(o[id][0]))`
    },
    `,${load}=>{${load}.O(0,["shared"],()=>${load}("./entry.js"))}`
  )

  const start = addFile(
    "runtime",
    `(()=>{var a={},c={},l=self.webpackChunkfake=self.webpackChunkfake||[];
function n(e){return(c[e]||(a[e](c[e]={exports:{}},c[e].exports,n),c[e])).exports}
n.O=(e,t,o)=>o();n.h=()=>"${hashBytes(JSON.stringify(written)).slice(0, 16)}";n.p="./";n.f={};
n.u=e=>e+"."+${JSON.stringify(scriptHashes)}[e]+".js";
n.miniCssF=e=>e+"."+${JSON.stringify(styleHashes)}[e]+".css";
n.f.miniCss=(e,t)=>{(${JSON.stringify(Object.fromEntries(Object.keys(styles).map((id) => [id, 1])))})[e]&&t.push(new Promise(o=>{
document.head.append(Object.assign(document.createElement("link"),{rel:"stylesheet",href:n.p+n.miniCssF(e),onload:o}))}))};
n.e=e=>{var t=[import(n.p+n.u(e))];n.f.miniCss(e,t);return Promise.all(t)};
l.push=([,e,t])=>{Object.assign(a,e);t&&t(n)};l.forEach(l.push)})()`
  )

  return writeBuild({
    "index.json": createIndex(Object.keys(stories).map((id) => ({ id, importPath: `./src/${id}.stories.ts` }))),
    "iframe.html": pageWith(
      `<script>${PAGE_SCRIPT}</script><script type="module">import './runtime.${start}.js';import './main.${main}.js'</script>`
    ),
    ...written,
    ...files
  })
}
