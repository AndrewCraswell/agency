import type { CloudFile, CloudProvider } from "../domain/cloudMedia"
import { isVideoSource } from "../domain/media.ts"
import type { Organization, Workspace } from "../domain/model"

type Asset = Organization["media"][number]

export function sourceConnected(workspace: Workspace, provider: CloudProvider) {
  return (
    provider === "Dropbox" ||
    (workspace.cloudLibrary?.connected.includes(provider) ?? ["Google Drive", "Google Photos"].includes(provider))
  )
}

export function connectSource(workspace: Workspace, provider: CloudProvider) {
  const library: NonNullable<Workspace["cloudLibrary"]> = workspace.cloudLibrary ?? {
    connected: ["Google Drive", "Google Photos"],
    files: []
  }

  if (!library.connected.includes(provider)) {
    library.connected.push(provider)
  }

  workspace.cloudLibrary = library

  return library
}

export function stageSourceFiles(workspace: Workspace, provider: CloudProvider, uploads: Asset[], replace?: CloudFile) {
  if (
    !sourceConnected(workspace, provider) ||
    !uploads.length ||
    uploads.some((asset) => asset.workspaceId !== workspace.id)
  ) {
    return { error: "Choose files from this workspace." }
  }

  const files = workspace.cloudLibrary?.files ?? []
  const existing = files.find((file) => file.provider === provider && file.id === replace?.id)

  if (replace) {
    if (!existing || existing.version !== replace.version || uploads.length !== 1) {
      return { error: "The source changed. Reopen it and try again." }
    }

    const [asset] = uploads

    if (isVideoSource(existing.src) !== isVideoSource(asset.src)) {
      return { error: "Choose the same kind of media as the original." }
    }

    if (existing.src === asset.src) {
      return { error: "This file hasn’t changed. Choose a different version." }
    }

    existing.name = asset.name
    existing.src = asset.src
    existing.version += 1

    return { files: [existing] }
  }

  const library = connectSource(workspace, provider)
  const staged = new Map<string, CloudFile>()

  for (const { id, src, name, folder } of uploads) {
    let file = library.files.find((item) => item.provider === provider && item.name === name && item.folder === folder)

    if (!file) {
      file = { id, src, name, provider, folder, version: 1 }
      library.files.unshift(file)
    } else if (file.src !== src) {
      file.version += 1
      file.src = src
    }

    staged.set(file.id, file)
  }

  return { files: [...staged.values()] }
}

export function latestImport(media: Asset[], workspaceId: string, file: CloudFile) {
  let latest: Asset | undefined

  for (const asset of media) {
    if (
      asset.workspaceId === workspaceId &&
      asset.origin?.id === file.id &&
      asset.origin.version > (latest?.origin?.version ?? 0)
    ) {
      latest = asset
    }
  }

  return latest
}

export function importSourceFiles(
  w: Organization,
  workspaceId: string,
  requested: CloudFile[],
  importedAt: string,
  folder?: string
) {
  const workspace = w.workspaces.find((item) => item.id === workspaceId)
  const files = workspace?.cloudLibrary?.files ?? []
  const selected = new Map<string, CloudFile>()

  for (const request of requested) {
    const file = files.find((item) => item.id === request.id)

    if (!file || file.version !== request.version || file.provider !== request.provider || file.src !== request.src) {
      return undefined
    }

    selected.set(file.id, file)
  }

  const imported: Asset[] = []

  for (const file of selected.values()) {
    const { src, ...origin } = file
    const previous = latestImport(w.media, workspaceId, file)

    if (previous?.origin?.version === origin.version) {
      continue
    }

    // Each import points to immutable bytes. Posts, prior revisions and brand templates keep their original IDs.
    const asset = {
      id: crypto.randomUUID(),
      workspaceId,
      src,
      origin: { ...origin, importedAt },
      name: previous
        ? previous.name.replace(/ \(v\d+\)$/, "").slice(0, 130) + " (v" + origin.version + ")"
        : origin.name,
      folder: previous?.folder ?? (folder || origin.folder),
      tags: previous?.tags?.slice(),
      alt: previous?.alt ?? "",
      pinned: false
    }

    imported.push(asset)
  }

  w.media.unshift(...imported)

  return imported
}
