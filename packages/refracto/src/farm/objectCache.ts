import type { CheckCache, CheckedPage } from "../engine/accessibility.ts"
import type { FarmObjects } from "./httpObjects.ts"

export interface ObjectCache extends CheckCache {
  /** Gets a result that a story will probably ask for. */
  expect(this: void, key: string): void
  /** Which result a story asked for. */
  keyOf(this: void, story: string): string | undefined
}

/** Keeps the results of accessibility checks with a farm's other files, so that all of its machines share them. */
export function objectCache(objects: FarmObjects, folder: string): ObjectCache {
  const nameOf = (key: string) => `${folder}/${key}.json`
  const expected = new Map<string, Promise<CheckedPage | null>>()
  const asked = new Map<string, string>()

  async function load(key: string): Promise<CheckedPage | null> {
    const saved = await objects.read(nameOf(key))

    return saved && JSON.parse(new TextDecoder().decode(saved.bytes))
  }

  return {
    expect(key) {
      // If this one can't be read, the story asks for it again when it needs it.
      expected.set(key, expected.get(key) ?? load(key).catch(() => null))
    },
    keyOf: (story) => asked.get(story),
    async read(key, story) {
      asked.set(story, key)

      return (await expected.get(key)) ?? load(key)
    },
    async write(key, page) {
      const bytes = new TextEncoder().encode(JSON.stringify(page))
      await objects.write(nameOf(key), bytes, { contentType: "application/json", isImmutable: true })
    }
  }
}
