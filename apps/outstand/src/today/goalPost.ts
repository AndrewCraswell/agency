import { createPost } from "../domain/posts"

export function goalPost(workspaceId: string, name: string) {
  const format = name === "Text" ? "Text" : "Social"
  const p = createPost(name === "Blog article" ? "Article" : format, workspaceId)

  if (name === "Reel") {
    p.channels = ["Instagram"]
    p.variants.type = "Reel"
  } else if (!["All posts", "Blog article", "Social", "Text"].includes(name)) {
    p.channels = [name]
  }

  return p
}
