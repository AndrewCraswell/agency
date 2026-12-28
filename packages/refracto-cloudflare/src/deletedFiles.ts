import { deleteProjectObjects } from "@better-apps/refracto/adapters/projectObjects"
import type { DeletableObjects } from "@better-apps/refracto/contracts/objectStore"
import { attempted } from "./attempted.ts"
import type { OrganizationRecords } from "./organizationRecords.ts"

/** Cloudflare stops a Worker 30 seconds after its answer. */
const WORK_MS = 20_000

/** By then, whoever took a project is done with it, or was stopped. */
const TURN_MS = 60_000

/** How long to wait before looking for files that a workflow has saved since. */
const PAUSE_MS = 24 * 60 * 60_000

/** R2 lists and deletes this many at once. */
const MOST_AT_ONCE = 1000

export interface DeletedFilesOptions {
  /** The files of all projects. */
  objects: DeletableObjects
  records: Pick<OrganizationRecords, "checkDeletedAgain" | "takeDeleted">
}

/**
 * Deletes the files of projects that are gone. A project can have more files than one call has time for, so the next call goes
 * on where this one stops. It never rejects.
 */
export function deletedFiles({ objects, records }: DeletedFilesOptions): () => Promise<void> {
  async function cleanUp() {
    const endsAt = Date.now() + WORK_MS

    while (Date.now() < endsAt) {
      const project = await records.takeDeleted(new Date(Date.now() + TURN_MS))

      if (!project) {
        return
      }

      const place = { organization: project.organizationId, project: project.id }
      let hasMore = true

      while (hasMore && Date.now() < endsAt) {
        hasMore = await deleteProjectObjects(objects, place, MOST_AT_ONCE)
      }

      await records.checkDeletedAgain(project.id, new Date(Date.now() + (hasMore ? 0 : PAUSE_MS)))
    }
  }

  return async () => {
    const result = await attempted(cleanUp())

    if (result instanceof Error) {
      console.error("Some files of deleted projects are still there.", result)
    }
  }
}
