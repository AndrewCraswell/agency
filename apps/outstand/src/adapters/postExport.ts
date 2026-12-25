import type { Post } from "../domain/model"
import { csv } from "./csv.ts"

export function exportSelection(posts: Post[], nameOf: (id: string) => string) {
  return csv([
    ["Workspace", "Post", "Format", "Channels", "Labels", "Status", "Publish date", "Content"],
    ...posts.map((p) => [
      nameOf(p.workspaceId),
      p.title,
      p.format,
      p.channels.join(", "),
      p.labels?.join(", ") ?? "",
      p.status,
      p.date,
      p.body
    ])
  ])
}
