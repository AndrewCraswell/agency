import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import type { ObjectStore } from "@repo/refracto/contracts/objectStore"
import { contentTypeOf } from "@repo/refracto/engine/contentTypes"
import { storybookFolder } from "./storybookSite.ts"

const UPLOADS_AT_ONCE = 32

export interface BuiltStorybook {
  directory: string
  project: string
  runId: string
}

/** Saves a built Storybook for `storybookSite`. Returns how many files it has. */
export async function publishStorybook(objects: ObjectStore, storybook: BuiltStorybook): Promise<number> {
  const { directory, project, runId } = storybook
  const folder = storybookFolder(project, runId)
  const files = await listFiles(directory)
  const waiting = files.values()

  async function uploadNext() {
    for (const file of waiting) {
      // Named as browsers ask for it, for example with `%20` for a space.
      const { pathname } = new URL(
        path.relative(directory, file).split(path.sep).map(encodeURIComponent).join("/"),
        "http://a"
      )
      await objects.write(folder + pathname.slice(1), await readFile(file), {
        contentType: contentTypeOf(file),
        isImmutable: true
      })
    }
  }

  await Promise.all(Array.from({ length: UPLOADS_AT_ONCE }, uploadNext))

  return files.length
}

/**
 * The build can come from someone else's fork. A link in it could point to any file on this computer, so links stay out.
 * Node's own `recursive` option follows them.
 */
async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(
    entries.map((entry) => {
      const file = path.join(directory, entry.name)

      if (entry.isDirectory()) {
        return listFiles(file)
      }

      return entry.isFile() ? [file] : []
    })
  )

  return files.flat()
}
