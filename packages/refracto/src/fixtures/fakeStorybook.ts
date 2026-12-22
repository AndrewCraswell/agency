import { writeFile } from "node:fs/promises"
import path from "node:path"
import { createTemporaryFolder } from "./temporaryFolder.ts"

/**
 * Writes a tiny stand-in for a built Storybook. Each story is a script that runs in the page, and sends the same events
 * that Storybook sends. It takes milliseconds to make, and it can fail in ways a real story rarely does on demand.
 */
export async function createFakeStorybook(stories: Readonly<Record<string, string>>): Promise<string> {
  const directory = await createTemporaryFolder()
  const entries = Object.keys(stories).map((id) => [
    id,
    { type: "story", id, title: "Fake", name: id, tags: ["dev", "test"] }
  ])
  const cases = Object.entries(stories).map(([id, script]) => `${JSON.stringify(id)}: async () => {${script}\n}`)

  await Promise.all([
    writeFile(path.join(directory, "index.json"), JSON.stringify({ v: 5, entries: Object.fromEntries(entries) })),
    writeFile(
      path.join(directory, "iframe.html"),
      `<!doctype html><html lang="en"><title>Fake</title><body><main id="storybook-root"></main><script>
const listeners = {}
const channel = { on: (event, listener) => (listeners[event] ??= []).push(listener) }
const emit = (event, payload) => (listeners[event] ?? []).forEach((listener) => listener(payload))
const root = document.querySelector("#storybook-root")
const story = { parameters: {}, storyGlobals: {} }
globalThis.__STORYBOOK_ADDONS_CHANNEL__ = channel
globalThis.__STORYBOOK_PREVIEW__ = { currentRender: { story } }
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const stories = {${cases.join(",\n")}}
stories[new URLSearchParams(location.search).get("id")]().then(() => emit("storyFinished", { status: "success", reporters: [] }))
</script></body></html>`
    )
  ])

  return directory
}
