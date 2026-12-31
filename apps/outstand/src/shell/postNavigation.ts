import type { Workspace, Post } from "../domain/model"
import { busiestSlot, createPost, validSchedule } from "../domain/posts.ts"

export function defaultDraft(id: string, posts: Post[], workspace?: Workspace) {
  if (id === "02.12") {
    const pending = posts.filter((p) => p.date && ["Scheduled", "Approved", "On hold"].includes(p.status))
    const missed = pending.find((p) => !validSchedule(p.date, Date.now())) ?? pending[0]

    if (missed) {
      return missed
    }
  }

  if (id === "05.04") {
    const existing = posts.find(
      (p) =>
        p.workspaceId === workspace?.id &&
        p.format === "Article" &&
        p.status === "Draft" &&
        p.channels.includes("Shopify")
    )

    return existing ?? { ...createPost("Article", workspace?.id || ""), channels: ["Shopify"] }
  }

  if (["02.14", "02.15"].includes(id)) {
    const shared = busiestSlot(posts)

    if (shared) {
      return shared
    }
  }

  if (["09.04", "09.16", "09.17"].includes(id)) {
    const measured =
      posts.find((p) => p.status === "Published" && p.asset && p.gallery?.length) ??
      posts.find((p) => p.status === "Published" && p.asset && !p.video && !p.delivery)

    if (measured) {
      return measured
    }
  }

  if (id === "03.06") {
    const clip =
      posts.find((p) => p.video && p.status === "Draft" && p.variants.videoSrc) ?? posts.find((p) => p.video && p.asset)

    if (clip) {
      return clip
    }
  }

  if (["06.04", "06.05", "06.10"].includes(id)) {
    const failed = posts.find((p) => Object.values(p.delivery ?? {}).some((d) => d.status === "Failed"))

    if (failed) {
      return failed
    }
  }

  if (["04.06", "04.07", "04.09"].includes(id)) {
    const article = posts.find(
      (p) =>
        p.format === "Article" &&
        (id === "04.09" ? p.channels.includes("Webflow") : p.status === (id === "04.06" ? "Scheduled" : "Published"))
    )

    if (article) {
      return article
    }
  }

  if (id === "06.02") {
    const ready = posts.find(
      (p) => p.format === "Text" && p.status === "Approved" && !p.clientReview?.length && !p.delivery
    )

    if (ready) {
      return ready
    }
  }

  let format: Post["format"] = "Social"

  if (id.startsWith("04.") || id === "01.14") {
    format = "Article"
  }

  if (["03.03", "03.04", "06.02", "07.04", "07.09", "01.13"].includes(id)) {
    format = "Text"
  }

  return posts.find((p) => p.format === format) ?? createPost(format, workspace?.id || "")
}

export function editorFor(p: Post) {
  if (p.format === "Article") {
    return "04.03"
  }

  return p.format === "Text" ? "03.03" : "03.01"
}
