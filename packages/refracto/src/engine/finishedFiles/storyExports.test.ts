import { expect, it } from "vite-plus/test"
import { createIndex, writeBuild } from "../../fixtures/fakeStorybook.ts"
import { findSame, readFingerprints } from "../../fixtures/fingerprints.ts"

async function build(source: string, files: Record<string, string> = {}, names = true) {
  const entries = ["Light", "Dark"].map((id) => ({
    id,
    importPath: "./src/card.stories.ts",
    ...(names && { exportName: id })
  }))

  return readFingerprints(
    writeBuild({
      "index.json": createIndex(entries),
      "iframe.html": '<script type="module" src="./assets/main.js"></script>',
      "assets/main.js": 'const list={"./src/card.stories.ts":()=>import("./card.js")}',
      "assets/card.js": source,
      ...files
    })
  )
}

it.each([
  'export const Light={args:{label:"red"}}, Dark={}',
  'var a,b;function init(){a={args:{label:"red"}},b={}}init();export {a as Light,b as Dark}',
  'const a={render:()=>"red"},b={};export {a as Light,b as Dark}'
])("tracks an independent export in %s", async (code) => {
  expect(findSame(await build(code), await build(code.replace("red", "blue")))).toEqual(["Dark"])
})

it.each([
  'export const Light={color:"red"}, Dark={...Light}',
  'export const Light=setup("red"), Dark={}',
  'export const Light={color:"red"}, Dark={render:()=>Light.color}',
  'export const Light={color:"red"}, Dark={}; use(Light)',
  'export const Light={color:"red"}, Dark={}; eval("use(Light)")',
  'export const Light={}, Dark={}; export default {parameters:{color:"red"}}',
  'export const Light={...style("red")}, Dark={}',
  'const theme="red";export const Light={render:()=>theme},Dark={render:()=>theme}',
  'export const Light={color:"red"},Dark={};export {Light as theme}',
  'export const Light={color:"red"},Dark={};export default {decorators:[()=>Light.color]}',
  'export const Light={color:"red"},Dark={render:()=>read()};function read(){return Light.color}',
  'export const Light={[setTheme("red")]:1},Dark={}',
  'export const Light={args:[...setup("red")]},Dark={}',
  'export const Light={get color(){return "red"}},Dark={}',
  'export const Light={render:async()=>"red"},Dark={render:async()=>(await import(import.meta.url)).Light.render()}',
  'export const Light={color:"red"}, Dark={}; broken('
])("keeps shared or ambiguous changes in every fingerprint for %s", async (code) => {
  expect(findSame(await build(code), await build(code.replace("red", "blue")))).toEqual([])
})

it("uses the whole module without an export mapping", async () => {
  const code = 'export const Light={args:{label:"red"}}, Dark={}'
  expect(findSame(await build(code, {}, false), await build(code.replace("red", "blue"), {}, false))).toEqual([])
})

const withHelper = 'import {read} from "./helper.js";export const Light={color:"red"},Dark={render:()=>read()}'

it("keeps independent exports separate with Vite preloads and literal lazy imports in the preview", async () => {
  const files = {
    "assets/main.js": `const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/helper.js"])))=>i.map(i=>d[i]);
      const list={"./src/card.stories.ts":()=>load(()=>import("./card.js"),__vite__mapDeps([0]))};
      const lazy=()=>import("./helper.js")`,
    "assets/helper.js": 'export function read(){return "green"}'
  }

  expect(findSame(await build(withHelper, files), await build(withHelper.replace("red", "blue"), files))).toEqual([
    "Dark"
  ])
})

it.each([
  'import {Light} from "./card.js";export function read(){return Light.color}',
  'import * as stories from "./card.js";export function read(){return stories.Light.color}',
  'export {read} from "./bridge.js"',
  'export async function read(){return (await import("./ca"+"rd.js")).Light.color}',
  'import {Light} from "./card%2Ejs";export function read(){return Light.color}'
])("recaptures siblings when a helper can read the edited export via %s", async (helper) => {
  const files = {
    "assets/helper.js": helper,
    "assets/bridge.js": 'import {Light} from "./card.js";export function read(){return Light.color}'
  }

  expect(findSame(await build(withHelper, files), await build(withHelper.replace("red", "blue"), files))).toEqual([])
})

it("keeps siblings together when the preview already loaded a helper with a computed import", async () => {
  const files = {
    "assets/main.js": 'import "./helper.js";const list={"./src/card.stories.ts":()=>import("./card.js")}',
    "assets/helper.js": 'export async function read(){return (await import("./ca"+"rd.js")).Light.color}'
  }

  expect(findSame(await build(withHelper, files), await build(withHelper.replace("red", "blue"), files))).toEqual([])
})

it("isolates a story edit when a cycle stays inside helpers, but propagates a helper edit", async () => {
  const files = {
    "assets/helper.js": 'import {value} from "./bridge.js";export function read(){return value()}',
    "assets/bridge.js": 'import "./helper.js";export const value=()=>new URL("green.png",import.meta.url).href'
  }

  const original = await build(withHelper, files)
  expect(findSame(original, await build(withHelper.replace("red", "blue"), files))).toEqual(["Dark"])
  files["assets/bridge.js"] = files["assets/bridge.js"].replace("green", "blue")
  expect(findSame(original, await build(withHelper, files))).toEqual([])
})
