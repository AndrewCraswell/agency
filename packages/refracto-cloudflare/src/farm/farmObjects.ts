import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import { hashBytes } from "@better-apps/refracto/hash"

type FarmObjects = Omit<ObjectStore, "list">

/** The files that a farm has to do with. The same bucket can hold more, such as a dashboard's runs. */
const FARM_FILE =
  /^(?:images\/[\da-f]{64}\.png|previews\/[\da-f]{64}\.webp|files\/[\da-f]{64}|checks\/[\w-]+\/[\w-]+\.json)$/

/** Files whose name says what is in them. */
const NAMED_BY_CONTENT = /^(?:images|files)\/(?<hash>[\da-f]{64})/

/** How often to try to save a file. R2 takes one write per second for each name, and refuses the others. */
const ATTEMPTS = 5
const PAUSE_MS = 300

/**
 * Limits what a machine can do to the farm's own files. A machine runs the code of a branch that nobody has reviewed yet, so
 * it must not be able to change an approved picture.
 */
export function farmObjects(objects: ObjectStore): FarmObjects {
  return {
    name: objects.name,
    has: async (key) => FARM_FILE.test(key) && objects.has(key),
    read: async (key, length) => (FARM_FILE.test(key) ? objects.read(key, length) : null),
    async write(key, bytes, options) {
      const hash = NAMED_BY_CONTENT.exec(key)?.groups?.hash

      if (!FARM_FILE.test(key) || (hash && hash !== hashBytes(bytes))) {
        return false
      }

      for (let attempt = 1; ; attempt += 1) {
        // Every file here stays as it was first written. So if two save the same one at once, either will do.
        if (await objects.has(key)) {
          return true
        }

        try {
          return await objects.write(key, bytes, options)
        } catch (error) {
          if (attempt === ATTEMPTS) {
            throw error
          }
        }

        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
      }
    }
  }
}
