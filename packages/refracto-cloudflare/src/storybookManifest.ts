import type { DeletableObjects, ObjectStore } from "@better-apps/refracto/contracts/objectStore"

export const START_PAGE = "index.html"
export const ASSETS = "storybook-assets/"
const MANIFESTS = "storybooks/"
export const manifestKey = (run: string) => `${MANIFESTS}${run}/manifest.json`

/** Only a completed upload publishes this mapping. Asset names come from hashes, never from a requested path. */
async function readManifest(objects: ObjectStore, key: string) {
  const stored = await objects.read(key)

  if (!stored) {
    return null
  }

  const entries: Record<string, string> = JSON.parse(new TextDecoder().decode(stored.bytes))
  const files = new Map(Object.entries(entries))

  for (const hash of files.values()) {
    if (!/^[a-f0-9]{64}$/.test(hash) || hash !== String(hash)) {
      throw new Error("Invalid Storybook file.")
    }
  }

  if (!files.has(START_PAGE)) {
    throw new Error("Incomplete Storybook manifest.")
  }

  return files
}

export async function readAsset(objects: ObjectStore, run: string, name: string) {
  const hash = (await readManifest(objects, manifestKey(run)))?.get(name)

  return hash ? objects.read(ASSETS + hash) : null
}

/** Only during the publisher's quiet maintenance window. A failed upload may have left assets without a manifest. */
export async function pruneAssets(objects: DeletableObjects, isIdle: () => Promise<boolean>) {
  const list = () => objects.list(MANIFESTS, Number.MAX_SAFE_INTEGER)
  const before = await list()
  const unused = new Set((await objects.list(ASSETS, Number.MAX_SAFE_INTEGER)).map(({ key }) => key))

  for (const { key } of before) {
    const manifest = await readManifest(objects, key)

    if (!manifest) {
      return
    }

    for (const hash of manifest.values()) {
      unused.delete(ASSETS + hash)
    }
  }

  if (!unused.size || JSON.stringify(before) !== JSON.stringify(await list()) || !(await isIdle())) {
    return
  }

  await objects.delete([...unused])
}
