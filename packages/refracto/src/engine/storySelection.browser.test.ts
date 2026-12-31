import { expect, it } from "vite-plus/test"
import type { RunRecord } from "../contracts/runRecord.ts"
import { createProject } from "../fixtures/fakeProject.ts"
import { createIndex, pageWith, PAGE_SCRIPT, writeBuild } from "../fixtures/fakeStorybook.ts"
import type { SavedCaptures } from "./storySelection.ts"

const independent = 'export const Light={color:"red"},Dark={color:"green"}'
const throughHelper = 'import {read} from "./helper.js";export const Light={color:"red"},Dark={render:()=>read()}'
const readSibling = 'import {Light} from "./card.js";export function read(){return Light.color}'

interface Example {
  code: string
  helper?: string
  bridge?: string
  preview?: string
  css?: string
}

/** Two exports in one Vite module. The page renders their actual return values, including asynchronous imports. */
function build({ code, helper, bridge, preview = "", css = "" }: Example, color: string) {
  const entries = ["Light", "Dark"].map((id) => ({ id, exportName: id, importPath: "./src/card.stories.ts" }))
  const paint = (text: string) => text.replaceAll("red", color)

  return writeBuild({
    "index.json": createIndex(entries),
    "iframe.html": pageWith(
      `<link rel="stylesheet" href="./assets/theme.css"><script>${PAGE_SCRIPT}</script><script type="module" src="./assets/main.js"></script>`
    ),
    "assets/main.js": `${preview}
      const list={"./src/card.stories.ts":()=>import("./card.js")}
      show(async()=>{
        const current=(await list["./src/card.stories.ts"]())[id]
        const color=await (current.render?.() ?? current.color)
        root.innerHTML='<h1>Card</h1><div style="height:80px"></div>'
        if(color)root.lastElementChild.style.background=color
      })`,
    "assets/card.js": paint(code),
    "assets/theme.css": paint(css),
    ...(helper && { "assets/helper.js": paint(helper) }),
    ...(bridge && { "assets/bridge.js": paint(bridge) })
  })
}

function pictures(run: RunRecord) {
  return run.results.map(({ storyId, outcome }) => {
    if (outcome.status !== "captured") {
      throw new Error(`No picture of ${storyId}: ${outcome.status}`)
    }

    return { storyId, image: outcome.visual.image, status: outcome.visual.status }
  })
}

const both = ["Dark", "Light"]

it.each<[string, Example, string[]]>([
  ["independent arguments", { code: independent }, ["Light"]],
  ["a shared variable", { code: 'const theme="red";export const Light={color:theme},Dark={render:()=>theme}' }, both],
  ["a direct reference", { code: 'export const Light={color:"red"},Dark={render:()=>Light.color}' }, both],
  ["a circular import", { code: throughHelper, helper: readSibling }, both],
  [
    "a re-export through a third module",
    { code: throughHelper, helper: 'export {read} from "./bridge.js"', bridge: readSibling },
    both
  ],
  [
    "a computed import in a helper shared with the preview",
    {
      code: throughHelper,
      preview: 'import "./helper.js"',
      helper: 'export async function read(){return (await import("./ca"+"rd.js")).Light.color}'
    },
    both
  ],
  [
    "a CSS variable",
    { code: "export const Light={},Dark={}", css: ":root{--color:red}main div{background:var(--color)}" },
    both
  ]
])("matches a full capture after changing %s", async (_name, example, expected) => {
  const project = await createProject()
  const first = await project.runInFull(await build(example, "red"))
  await project.acceptEverything(first.run)
  const next = await build(example, "blue")
  const captured: string[] = []

  const incremental = await project.run(next, {
    onlyChangedSince: first.captures,
    onResult: ({ storyId }) => captured.push(storyId)
  })

  const fresh = pictures(await project.run(next))
  expect(fresh.filter(({ status }) => status === "changed").map(({ storyId }) => storyId)).toEqual(expected)
  expect(captured.toSorted()).toEqual(expected)
  expect(pictures(incremental)).toEqual(fresh)
})

it("keeps pending pixels under review across pushes and restores the approved pixels on a revert", async () => {
  const project = await createProject()
  const original = await build({ code: independent }, "red")
  const first = await project.runInFull(original)
  await project.acceptEverything(first.run)
  const edited = await build({ code: independent }, "blue")
  const captured: string[] = []
  let since: SavedCaptures | null = first.captures

  const push = (directory: string) =>
    project.run(directory, {
      onlyChangedSince: since,
      onResult: ({ storyId }) => captured.push(storyId),
      onFinish: async (_run, captures) => {
        since = captures
      }
    })

  const changed = pictures(await push(edited))
  expect(changed).toContainEqual(expect.objectContaining({ storyId: "Light", status: "changed" }))
  expect(pictures(await push(edited))).toEqual(changed)
  const reverted = pictures(await push(original))
  expect(reverted).toEqual(pictures(await project.run(original)))
  expect(captured).toEqual(["Light"])
})

it("restores the approved pictures when a merge receives only the manifest", async () => {
  const project = await createProject()
  const directory = await build({ code: independent }, "red")
  const first = await project.runInFull(directory)
  await project.acceptEverything(first.run)
  const { blobs } = await createProject()
  const captured: string[] = []

  const merged = await project.run(directory, {
    onlyChangedSince: first.captures,
    blobs,
    onResult: ({ storyId }) => captured.push(storyId)
  })

  expect(captured.toSorted()).toEqual(both)

  for (const { image } of pictures(first.run)) {
    expect(await blobs.read(image)).toEqual(await project.blobs.read(image))
  }

  expect(pictures(merged).map(({ status }) => status)).toEqual(["unchanged", "unchanged"])
})
