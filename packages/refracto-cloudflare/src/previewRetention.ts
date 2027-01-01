import type { DeletableObjects } from "@better-apps/refracto/contracts/objectStore"
import { RetentionPolicy } from "@better-apps/refracto/retentionPolicy"
import { manifestKey } from "./storybookManifest.ts"

const folder = (number: number) => `published-storybooks/${number}/`

export async function removePreview(objects: DeletableObjects, number: number, id: string) {
  if (!/^[\w-]+$/.test(id)) {
    throw new Error("Invalid Storybook ID.")
  }

  // Other previews can still refer to these same assets.
  await objects.delete([manifestKey(id), folder(number) + id])
}

/** Each publisher adds its own immutable marker last. A late upload can only retire older completed builds or itself. */
export async function publishPreview(
  objects: DeletableObjects,
  number: number,
  id: string
): Promise<void | "superseded"> {
  const prefix = folder(number)
  await objects.write(prefix + id, new Uint8Array(), { contentType: "application/octet-stream" })
  const published = await objects.list(prefix, Number.MAX_SAFE_INTEGER)
  const ids = published.map(({ key }) => key.slice(prefix.length))
  const newest = RetentionPolicy.latestPreview(ids)

  for (const older of ids.filter((run) => run !== newest)) {
    await removePreview(objects, number, older)
  }

  if (newest !== id) {
    return "superseded"
  }
}
