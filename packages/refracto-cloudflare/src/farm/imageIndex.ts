import { listImages } from "@better-apps/refracto/adapters/projectObjects"
import { imageKeys } from "@better-apps/refracto/adapters/reviewPublisher"
import type { DeletableObjects } from "@better-apps/refracto/contracts/objectStore"
import type { D1Database } from "../organizationRecords.ts"

export type ImageDatabase = Pick<D1Database, "prepare">

const CHUNK = 512

/** D1 holds only facts verified by the trusted publisher. Untrusted capture clients cannot add entries. */
export function imageIndex(database: ImageDatabase, project: string, objects: DeletableObjects) {
  async function lookup(hashes: readonly string[]) {
    const found = new Set<string>()

    for (let start = 0; start < hashes.length; start += CHUNK) {
      const batch = hashes.slice(start, start + CHUNK)

      const rows = await database
        .prepare("SELECT hash FROM farm_images WHERE project=? AND hash IN (SELECT value FROM json_each(?))")
        .bind(project, JSON.stringify(batch))
        .all()

      for (const row of rows.results) {
        if ("hash" in row) {
          found.add(imageKeys.element.parse(row.hash))
        }
      }
    }

    return found
  }

  // Multiple publishers can coexist. Retirement is exclusive, and invalidates the index before R2 deletion.
  async function locked(exclusive: boolean, operation: () => Promise<Response>) {
    const owner = crypto.randomUUID()

    const result = await database
      .prepare(`INSERT INTO farm_leases(project,owner,exclusive,expires)
      SELECT ?,?,?,unixepoch()+1800 WHERE NOT EXISTS
      (SELECT 1 FROM farm_leases WHERE project=? AND expires>unixepoch() AND (exclusive=1 OR ?=1)) RETURNING owner`)
      .bind(project, owner, Number(exclusive), project, Number(exclusive))
      .run()

    if (!result.results.length) {
      return new Response(null, { status: 409 })
    }

    try {
      return await operation()
    } finally {
      await database
        .prepare("DELETE FROM farm_leases WHERE project=? AND (owner=? OR expires<=unixepoch())")
        .bind(project, owner)
        .run()
    }
  }

  async function confirm(hashes: string[]) {
    const known = await lookup(hashes)
    const unknown = hashes.filter((hash) => !known.has(hash))

    if (!unknown.length) {
      return known
    }

    // A new project can have thousands of new images on its first publication.
    const listed = unknown.length > 256 && !known.size ? await listImages(objects.list.bind(objects)) : null
    const all = listed && new Set(listed)
    const verified: string[] = []

    for (let start = 0; start < unknown.length; start += 32) {
      const batch = unknown.slice(start, start + 32)

      const found = all
        ? batch.map((hash) => all.has(hash))
        : await Promise.all(batch.map((hash) => objects.has("images/" + hash + ".png")))

      verified.push(...batch.filter((_, i) => found[i]))
    }

    if (verified.length && !known.size) {
      await objects.write("farm-index", new Uint8Array(), { contentType: "application/octet-stream", createOnly: true })
    }

    for (let start = 0; start < verified.length; start += CHUNK) {
      await database
        .prepare("INSERT OR IGNORE INTO farm_images(project,hash) SELECT ?,value FROM json_each(?)")
        .bind(project, JSON.stringify(verified.slice(start, start + CHUNK)))
        .run()
    }

    return new Set([...known, ...verified])
  }

  async function retire(hashes: string[]) {
    return locked(true, async () => {
      for (let start = 0; start < hashes.length; start += CHUNK) {
        const batch = hashes.slice(start, start + CHUNK)
        await database
          .prepare("DELETE FROM farm_images WHERE project=? AND hash IN (SELECT value FROM json_each(?))")
          .bind(project, JSON.stringify(batch))
          .run()
        await objects.delete(batch.map((hash) => "images/" + hash + ".png"))
      }

      return new Response(null, { status: 204 })
    })
  }

  return { lookup, confirm, retire, publish: (operation: () => Promise<Response>) => locked(false, operation) }
}
