import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import { contentTypeOf } from "@better-apps/refracto/engine/contentTypes"
import { START_PAGE, storybookFolder } from "./storybookSite.ts"

const UPLOADS_AT_ONCE = 32

export interface BuiltStorybook {
  directory: string
  project: string
  runId: string
}

/**
 * Saves a built Storybook for `storybookSite`. Returns how many files it has. The dashboard shows it once the start page is
 * there, so that page comes last. When an upload fails halfway, the run has no Storybook.
 */
export async function publishStorybook(objects: ObjectStore, storybook: BuiltStorybook): Promise<number> {
  const { directory, project, runId } = storybook
  const folder = storybookFolder(project, runId)
  const startPage = path.join(directory, START_PAGE)
  const files = await listFiles(directory)
  const waiting = files.filter((file) => file !== startPage).values()

  if (!files.includes(startPage)) {
    throw new Error(`There is no Storybook in ${directory}, because it has no ${START_PAGE}.`)
  }

  async function upload(file: string) {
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

  async function uploadNext() {
    for (const file of waiting) {
      await upload(file)
    }
  }

  await Promise.all(Array.from({ length: UPLOADS_AT_ONCE }, uploadNext))
  await upload(startPage)

  return files.length
}

/**
 * A link in the build could point to any file on this computer, so links stay out.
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
