import { readdir, readFile, stat } from "node:fs/promises"
import path from "node:path"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import type { StorybookStore } from "@better-apps/refracto/contracts/storybookStore"
import { contentTypeOf } from "@better-apps/refracto/engine/contentTypes"
import { START_PAGE, storybookFolder } from "./storybookSite.ts"

const UPLOADS_AT_ONCE = 32

/** Storybook writes this with `--stats-json`. It lists the project's source files, and no page needs it. */
const STATS_FILE = "preview-stats.json"

/** Far more than a Storybook needs. Storage costs money, and anyone's pull request can bring one. */
const MOST_BYTES = 500_000_000
const MOST_FILES = 20_000

/**
 * Keeps the Storybooks of one project in an object store, where `storybookSite` finds them. The dashboard opens a Storybook
 * once its start page is there, so that page comes last. When an upload fails halfway, the run has no Storybook.
 */
export function storybooksIn(
  objects: ObjectStore,
  project: string,
  { takesForks = false }: Pick<StorybookStore, "takesForks"> = {}
): StorybookStore {
  return {
    name: objects.name,
    takesForks,
    async save(runId, buildDir) {
      const folder = storybookFolder(project, runId)
      const startPage = path.join(buildDir, START_PAGE)
      const files = (await listFiles(buildDir)).filter((file) => file !== path.join(buildDir, STATS_FILE))
      const waiting = files.filter((file) => file !== startPage).values()

      if (!files.includes(startPage)) {
        throw new Error(`There is no Storybook in ${buildDir}, because it has no ${START_PAGE}.`)
      }

      const sizes = await Promise.all(files.map(async (file) => (await stat(file)).size))

      if (files.length > MOST_FILES || sizes.reduce((total, size) => total + size, 0) > MOST_BYTES) {
        throw new Error("This Storybook is too large. The dashboard takes up to 500 MB and 20,000 files.")
      }

      async function upload(file: string) {
        // Named as browsers ask for it, for example with `%20` for a space.
        const { pathname } = new URL(
          path.relative(buildDir, file).split(path.sep).map(encodeURIComponent).join("/"),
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
    },
    has: (runId) => objects.has(storybookFolder(project, runId) + START_PAGE)
  }
}

/**
 * A link in the build could point to any file on this computer, so links stay out.
 * Node's own `recursive` option follows them.
 */
async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true })

  const files = await Promise.all(
    entries.map(async (entry) => {
      const file = path.join(directory, entry.name)

      if (entry.isDirectory()) {
        return listFiles(file)
      }

      return entry.isFile() ? [file] : []
    })
  )

  return files.flat()
}
