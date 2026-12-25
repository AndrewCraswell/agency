import type { Post } from "./model"

export function postLabels(post: Post) {
  return [
    ...(post.labels ?? []),
    ...(post.variants.tags ?? "")
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    post.format,
    ...(post.video ? ["Video"] : []),
    ...(post.gallery?.length ? ["Carousel"] : []),
    ...(post.body.match(/#[\p{L}\p{N}_]+/gu) ?? [])
  ]
}

export function changeLabel(posts: Post[], value: string, remove: boolean) {
  const label = value.trim()
  const matches = (entry: string) => entry.toLowerCase() === label.toLowerCase()
  const edits = posts.filter((p) => !!p.labels?.some(matches) === remove)

  if (!label || label.length > 150 || !edits.length || (!remove && edits.some((p) => (p.labels?.length ?? 0) >= 40))) {
    return false
  }

  for (const post of edits) {
    const labels = post.labels ?? []
    post.labels = remove ? labels.filter((entry) => !matches(entry)) : [...labels, label]
  }

  return true
}
