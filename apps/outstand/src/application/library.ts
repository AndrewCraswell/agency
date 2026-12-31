import type { Post, PostTemplate, Organization } from "../domain/model"
import { createPost } from "../domain/posts.ts"

type Asset = Organization["media"][number]

export function matchesMedia(item: Asset, query: string, workspace = "") {
  if (!query.trim()) {
    return true
  }

  const fields = [
    item.name,
    item.alt,
    item.folder,
    ...(item.tags ?? []),
    workspace,
    item.origin?.provider,
    item.origin?.name,
    item.origin?.folder
  ]
    .join(" ")
    .toLowerCase()

  return query
    .trim()
    .toLowerCase()
    .split(/\s+/u)
    .every((term) => fields.includes(term))
}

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

const placeholder = /\{([\p{L}][\p{L}\d_ ]{0,39})\}/gu

export function templateFields(template: Pick<PostTemplate, "body">) {
  return [...new Set(Array.from(template.body.matchAll(placeholder), (match) => match[1]))]
}

export function templateDraft(workspaceId: string, template: PostTemplate, fields: Map<string, string>) {
  const { format, title, channels, asset, alt, gallery } = template
  const body = template.body.replace(placeholder, (_, name: string) => fields.get(name)?.trim() ?? "")

  if (!body.trim() || body.length > 60000 || templateFields(template).some((key) => !fields.get(key)?.trim())) {
    return undefined
  }

  return {
    ...createPost(format, workspaceId, title, body),
    channels: [...channels],
    asset,
    alt,
    gallery: gallery?.slice()
  }
}

export function postTemplate(p: Post): PostTemplate {
  const { title, body, channels, asset, alt, gallery, format } = p

  return { id: crypto.randomUUID(), title, body, channels, asset, alt, gallery, format }
}

export function saveTemplate(w: Organization, p: Post) {
  const brand = w.workspaces.find((c) => c.id === p.workspaceId)

  if (!brand || p.video || !p.channels.length || !p.title.trim() || !p.body.trim()) {
    return false
  }

  brand.templates = [...(brand.templates ?? []), postTemplate(p)]

  return true
}

export function applyPhotoEdits(w: Organization, draft: Post, crops: Map<string, Asset>) {
  const ids = [draft.asset, ...(draft.gallery ?? [])]
  const variants = { ...draft.variants }
  const library = { ...w, media: w.media.slice() }

  for (const [original, crop] of crops) {
    const index = ids.indexOf(original)
    const current = w.media.find((m) => m.id === original && m.workspaceId === draft.workspaceId)

    if (!current || index === -1 || draft.workspaceId !== crop.workspaceId) {
      return false
    }

    const { id } = addMedia(library, {
      ...current,
      id: crop.id,
      src: crop.src,
      origin: undefined,
      name: current.name.slice(0, 145) + " crop",
      pinned: false
    })

    if (id !== original && ids.includes(id)) {
      return false
    }

    ids[index] = id

    if (index > 0 && variants["alt-" + original] !== undefined) {
      variants["alt-" + id] = variants["alt-" + original]
    }
  }

  w.media = library.media
  const [asset, ...gallery] = ids

  return { ...draft, asset, gallery, variants }
}

export function mediaTags(input: string) {
  return [
    ...new Set(
      input
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ]
}

export function tagLimit(tags: string[]) {
  return tags.length > 20 || tags.some((s) => s.length > 40)
}

export function organizeMedia(
  media: Asset[],
  workspaceId: string,
  ids: Set<string>,
  folder: string | undefined,
  tags: string[]
) {
  const selected = media.filter((asset) => asset.workspaceId === workspaceId && ids.has(asset.id))
  const changes = selected.map((item) => ({ item, merged: [...new Set([...(item.tags ?? []), ...tags])] }))

  if (selected.length !== ids.size || changes.some(({ merged }) => tagLimit(merged))) {
    return false
  }

  for (const { item, merged } of changes) {
    if (folder !== undefined) {
      item.folder = folder.trim()
    }

    if (tags.length) {
      item.tags = merged
    }
  }

  return true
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
