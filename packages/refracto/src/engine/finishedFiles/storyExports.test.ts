import { expect, it } from "vite-plus/test"
import { createFakeViteStorybook, createIndex } from "../../fixtures/fakeStorybook.ts"
import { editFiles, findSame, readFingerprints } from "../../fixtures/fingerprints.ts"

async function build(source: string, names = true) {
  const dir = await createFakeViteStorybook({ card: "" })

  const entries = ["Light", "Dark"].map((id) => ({
    id,
    importPath: "./src/card.stories.ts",
    ...(names && { exportName: id })
  }))

  await editFiles(dir, /^index\.json$/, () => createIndex(entries))
  await editFiles(dir, /card-[\da-f]+\.js$/, () => source)

  return readFingerprints(dir)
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
  'export const Light={color:"red"}, Dark={}; broken('
])("keeps shared or ambiguous changes in every fingerprint for %s", async (code) => {
  expect(findSame(await build(code), await build(code.replace("red", "blue")))).toEqual([])
})

it("uses the whole module without an export mapping", async () => {
  const code = 'export const Light={args:{label:"red"}}, Dark={}'
  expect(findSame(await build(code, false), await build(code.replace("red", "blue"), false))).toEqual([])
})
