import type { Post, Organization } from "../domain/model"

type Asset = Organization["media"][number]

export function findMedia(media: Asset[], asset: Asset) {
  return media.find((m) => m.workspaceId === asset.workspaceId && m.src === asset.src)
}

export function addMedia(w: Organization, asset: Asset) {
  const existing = findMedia(w.media, asset)

  if (existing) {
    return existing
  }

  w.media.unshift(asset)

  return asset
}

export function saveTemplate(w: Organization, p: Post) {
  const brand = w.workspaces.find((c) => c.id === p.workspaceId)

  if (!brand || !p.title.trim() || !p.body.trim()) {
    return false
  }

  const { title, body, channels, asset, alt, gallery, format } = p
  brand.templates = [
    ...(brand.templates ?? []),
    { id: crypto.randomUUID(), title, body, channels, asset, alt, gallery, format }
  ]

  return true
}

export function saveCrop(w: Organization, current: Asset, id: string, src: string) {
  return addMedia(w, { ...current, id, src, name: (current.name + " crop").slice(0, 150), pinned: false })
}

export function describeMedia(
  w: Organization,
  asset: Asset,
  { name, folder, labels, alt }: { name: string; folder: string; labels: string[]; alt: string }
) {
  const item = w.media.find((m) => m.id === asset.id && m.workspaceId === asset.workspaceId)

  if (item) {
    Object.assign(item, { name: name.trim(), folder: folder.trim(), tags: labels, alt: alt.trim() })
  }
}

export function togglePinned(w: Organization, id: string) {
  const item = w.media.find((m) => m.id === id)

  if (item) {
    item.pinned = !item.pinned
  }
}
