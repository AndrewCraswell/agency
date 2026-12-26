import type { FarmObjects } from "./httpObjects.ts"

/** Writes files while the machine already does something else. */
export interface WriteBehind {
  objects: FarmObjects
  /** Resolves when all that was written so far is there. Rejects when some of it couldn't be saved. */
  whenWritten(this: void): Promise<void>
}

export function writeBehind(objects: FarmObjects): WriteBehind {
  let written: Promise<void> = Promise.resolve()

  async function save(before: Promise<void>, ...[key, bytes, options]: Parameters<FarmObjects["write"]>) {
    const isThere = await objects.has(key)

    await Promise.all([before, isThere || objects.write(key, bytes, options)])
  }

  return {
    objects: {
      ...objects,
      // Whoever asks wants to know whether to write the file. That is decided here, while they go on.
      has: async () => false,
      async write(...file) {
        written = save(written, ...file)
        // `whenWritten` tells about it.
        written.catch(() => undefined)

        return true
      }
    },
    whenWritten: () => written
  }
}
