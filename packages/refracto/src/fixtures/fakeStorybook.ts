import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { hashBytes } from "../hash.ts"
import { createTemporaryFolder } from "./temporaryFolder.ts"

/** What Storybook offers to a page, and a few names that make the scripts of stories short. */
export const PAGE_SCRIPT = `
const listeners = {}
const channel = { on: (event, listener) => (listeners[event] ??= []).push(listener) }
const emit = (event, payload) => (listeners[event] ?? []).forEach((listener) => listener(payload))
const root = document.querySelector("#storybook-root")
const story = { parameters: {}, storyGlobals: {} }
globalThis.__STORYBOOK_ADDONS_CHANNEL__ = channel
globalThis.__STORYBOOK_PREVIEW__ = { currentRender: { story } }
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const id = new URLSearchParams(location.search).get("id")
const freezeAnimations = () => {
  const [off, frozen] = ["animation: none", "animation-delay: 0s; animation-direction: reverse; animation-play-state: paused; transition: none"]
    .map((rules) => "*, *:before, *:after { " + rules.replaceAll(/;|$/g, " !important;") + " }")
    .map((textContent) => document.head.appendChild(Object.assign(document.createElement("style"), { textContent })))
  document.body.clientHeight
  off.remove()
}
const enterPhase = (newPhase) => emit("storyRenderPhaseChanged", { newPhase, storyId: id })
const show = async (run) => {
  emit("storyPrepared")
  enterPhase("loading")
  enterPhase("rendering")
  await run()
  enterPhase("completing")
  if (navigator.userAgent.includes("StorybookTestRunner")) { freezeAnimations() } else { await pause(100) }
  enterPhase("completed")
  emit("storyFinished", { status: "success", reporters: [] })
}`

export const pageWith = (scripts: string) =>
  `<!doctype html><html lang="en"><title>Fake</title><body><main id="storybook-root"></main>${scripts}</body></html>`

/**
 * Writes a tiny stand-in for a built Storybook. Each story is a script that runs in the page. Like Storybook, it freezes
 * the story's animations for test runners, waits for them otherwise, and sends the same events. It takes milliseconds to
 * make, and it can fail in ways a real story rarely does on demand.
 */
export async function createFakeStorybook(
  stories: Readonly<Record<string, string>>,
  {
    startMs = 0,
    screens = {}
  }: {
    /** How long its code takes to start. */
    startMs?: number
    /** The screens that stories choose, as the global `viewport`. */
    screens?: Readonly<Record<string, string | { value: string; isRotated?: boolean }>>
  } = {}
): Promise<string> {
  const cases = Object.entries(stories).map(([id, script]) => `${JSON.stringify(id)}: async () => {${script}\n}`)

  return writeBuild({
    "index.json": createIndex(Object.keys(stories).map((id) => ({ id }))),
    "iframe.html": pageWith(`<script>${PAGE_SCRIPT}
const stories = {${cases.join(",\n")}}
story.storyGlobals.viewport = ${JSON.stringify(screens)}[id]
pause(${startMs}).then(() => show(stories[id]))
</script>`)
  })
}

/**
 * The same, but split into files the way Vite does it. Each story is a file of its own that loads the `shared` one, and
 * every name has a hash of the content in it. `files` are added as they are.
 */
export async function createFakeViteStorybook(
  stories: Readonly<Record<string, string>>,
  { shared = "", files = {} }: { shared?: string; files?: Readonly<Record<string, string>> } = {}
): Promise<string> {
  const assets: Record<string, string> = {}

  const addAsset = (name: string, content: string) => {
    const file = `${name}-${hashBytes(content).slice(0, 8)}.js`
    assets[`assets/${file}`] = content

    return file
  }

  const sharedFile = addAsset("shared", shared)

  const storyFiles = Object.entries(stories).map(([id, script]) => ({
    id,
    importPath: `./src/${id}.stories.ts`,
    file: addAsset(id, `import "./${sharedFile}";export default async()=>{${script}\n}`)
  }))

  const early = [sharedFile, ...storyFiles.map(({ file }) => file)].map((file) => `./${file}`)

  const lines = storyFiles.map(
    ({ importPath, file }, index) =>
      `${JSON.stringify(importPath)}:()=>load(()=>import(\`./${file}\`),__vite__mapDeps([${index + 1},0]),import.meta.url)`
  )

  const main = addAsset(
    "iframe",
    `const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=${JSON.stringify(early)})))=>i.map(i=>d[i]);
const load=(get)=>get();const list={${lines.join(",")}};
show(async()=>(await list["./src/"+id+".stories.ts"]()).default())`
  )

  return writeBuild({
    "index.json": createIndex(storyFiles.map(({ id, importPath }) => ({ id, importPath }))),
    "iframe.html": pageWith(`<script>${PAGE_SCRIPT}</script><script type="module" src="./assets/${main}"></script>`),
    ...assets,
    ...files
  })
}

export function createIndex(stories: readonly { id: string; importPath?: string }[]): string {
  const entries = stories.map((story) => [
    story.id,
    {
      type: "story",
      title: "Fake",
      name: story.id,
      importPath: `./src/${story.id}.stories.ts`,
      tags: ["dev", "test"],
      ...story
    }
  ])

  return JSON.stringify({ v: 5, entries: Object.fromEntries(entries) })
}

export async function writeBuild(files: Readonly<Record<string, string>>): Promise<string> {
  const directory = await createTemporaryFolder()

  for (const [file, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(directory, file)), { recursive: true })
    await writeFile(path.join(directory, file), content)
  }

  return directory
}
