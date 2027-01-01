import { readdir, readFile, stat } from "node:fs/promises"
import path from "node:path"
import type { DeletableObjects, ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import type { StorybookStore } from "@better-apps/refracto/contracts/storybookStore"
import { contentTypeOf } from "@better-apps/refracto/engine/contentTypes"
import { hashBytes } from "@better-apps/refracto/hash"
import { publishPreview } from "./previewRetention.ts"
import { ASSETS, START_PAGE, manifestKey } from "./storybookManifest.ts"

const UPLOADS_AT_ONCE = 32

/** Storybook writes this with `--stats-json`. It lists the project's source files, and no page needs it. */
const STATS_FILE = "preview-stats.json"

/** Far more than a Storybook needs. Storage costs money, and anyone's pull request can bring one. */
const MOST_BYTES = 500_000_000
const MOST_FILES = 20_000

/**
 * Upload each distinct asset once per project. The manifest makes the run visible only after every write succeeds.
 */
export function storybooksIn(
  objects: ObjectStore & Partial<Pick<DeletableObjects, "delete">>,
  { takesForks = false }: Pick<StorybookStore, "takesForks"> = {}
): StorybookStore {
  return {
    name: objects.name,
    takesForks,
    async save(runId, buildDir, pullRequest) {
      const startPage = path.join(buildDir, START_PAGE)
      const files = (await listFiles(buildDir)).filter((file) => file !== path.join(buildDir, STATS_FILE))
      const waiting = files.values()

      if (!files.includes(startPage)) {
        throw new Error(`There is no Storybook in ${buildDir}, because it has no ${START_PAGE}.`)
      }

      const sizes = await Promise.all(files.map(async (file) => (await stat(file)).size))

      if (files.length > MOST_FILES || sizes.reduce((total, size) => total + size, 0) > MOST_BYTES) {
        throw new Error("This Storybook is too large. The dashboard takes up to 500 MB and 20,000 files.")
      }

      const entries = new Map<string, string>()
      const known = new Set((await objects.list(ASSETS, Number.MAX_SAFE_INTEGER)).map(({ key }) => key))

      async function upload(file: string) {
        // Named as browsers ask for it, for example with `%20` for a space.
        const { pathname } = new URL(
          path.relative(buildDir, file).split(path.sep).map(encodeURIComponent).join("/"),
          "http://a"
        )

        const bytes = await readFile(file)
        const hash = hashBytes(bytes)
        const key = ASSETS + hash
        entries.set(pathname.slice(1), hash)

        if (known.has(key)) {
          return
        }

        known.add(key)

        if (!(await objects.write(key, bytes, { contentType: contentTypeOf(file), isImmutable: true }))) {
          throw new Error("The Storybook asset could not be uploaded.")
        }
      }

      async function uploadNext() {
        for (const file of waiting) {
          await upload(file)
        }
      }

      await Promise.all(Array.from({ length: UPLOADS_AT_ONCE }, uploadNext))

      const manifest = new TextEncoder().encode(
        JSON.stringify(Object.fromEntries([...entries].sort(([a], [b]) => a.localeCompare(b))))
      )

      if (
        !(await objects.write(manifestKey(runId), manifest, { contentType: "application/json", isImmutable: true }))
      ) {
        throw new Error("The Storybook manifest could not be published.")
      }

      if (pullRequest !== undefined && objects.delete) {
        return publishPreview({ ...objects, delete: objects.delete }, pullRequest, runId)
      }
    },
    has: (runId) => objects.has(manifestKey(runId))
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
