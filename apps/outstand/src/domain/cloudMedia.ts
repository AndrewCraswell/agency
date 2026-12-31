import { z } from "zod"
import type { Organization } from "./model"

export const cloudProvider = z.enum(["Google Drive", "Google Photos", "OneDrive", "Canva", "Figma", "Dropbox"])

export type CloudProvider = z.infer<typeof cloudProvider>

const sourceVersion = z.strictObject({
  id: z.uuid(),
  provider: cloudProvider,
  name: z.string().trim().min(1).max(150),
  folder: z.string().trim().min(1).max(250).optional(),
  version: z.number().int().positive()
})

const sourceFile = sourceVersion.extend({
  src: z.string().regex(/^\/(?:art\/[\w-]+|api\/media\/[a-f0-9-]{36})\.(?:jpe?g|png|webp|mp4|webm)$/)
})

export type CloudFile = z.infer<typeof sourceFile>

export const cloudOrigin = sourceVersion.extend({ importedAt: z.iso.datetime() })

export const cloudLibrary = z.strictObject({
  connected: z.array(cloudProvider).max(cloudProvider.options.length),
  files: z.array(sourceFile)
})

export function cloudChangesAllowed(before: Organization, after: Organization, local: boolean) {
  const prior = new Map(before.workspaces.map((workspace) => [workspace.id, workspace.cloudLibrary]))

  for (const { id, cloudLibrary: current } of after.workspaces) {
    const previous = prior.get(id)

    if (!current && !previous) {
      continue
    }

    if (!local && JSON.stringify(current) !== JSON.stringify(previous)) {
      return false
    }

    const files = new Map(current?.files.map((file) => [file.id, file]))

    for (const old of previous?.files ?? []) {
      const file = files.get(old.id)

      if (!file || file.provider !== old.provider || file.version !== old.version + Number(file.src !== old.src)) {
        return false
      }
    }
  }

  const imported = new Map(before.media.filter((asset) => asset.origin).map((asset) => [asset.id, asset]))

  for (const asset of after.media) {
    const old = imported.get(asset.id)

    if (old) {
      if (
        old.src !== asset.src ||
        old.workspaceId !== asset.workspaceId ||
        JSON.stringify(old.origin) !== JSON.stringify(asset.origin)
      ) {
        return false
      }

      imported.delete(asset.id)
    } else if (!local && asset.origin) {
      return false
    }
  }

  return imported.size === 0
}

export function validCloudReferences({ workspaces, media }: Organization) {
  const sources = new Map<string, CloudFile>()

  for (const { id, cloudLibrary: library } of workspaces) {
    for (const file of library?.files ?? []) {
      const key = id + "/" + file.id

      if (sources.has(key) || !library?.connected.includes(file.provider)) {
        return false
      }

      sources.set(key, file)
    }
  }

  const imported = new Set<string>()

  for (const { workspaceId, origin, src } of media) {
    if (!origin) {
      continue
    }

    const key = workspaceId + "/" + origin.id
    const file = sources.get(key)
    const version = key + "/" + origin.version

    if (
      imported.has(version) ||
      !file ||
      file.provider !== origin.provider ||
      origin.version > file.version ||
      (origin.version === file.version &&
        (file.src !== src || file.name !== origin.name || file.folder !== origin.folder))
    ) {
      return false
    }

    imported.add(version)
  }

  return true
}
