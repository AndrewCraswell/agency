import { z } from "zod"
import type { Job } from "../../application/dispatch"
import { articleHtml, supportsSeo } from "../../domain/article.ts"
import { https } from "../../domain/connections.ts"
import { platformByName, sites } from "../../domain/model.ts"

const snapshot = z.object({
  workspaceId: z.string(),
  content: z.object({
    platform: z.string(),
    title: z.string(),
    text: z.string(),
    format: z.enum(["Article", "Social", "Text"]),
    media: z.array(
      z.object({
        asset: z.string(),
        alt: z.string(),
        crop: z.object({ x: z.number(), y: z.number(), zoom: z.number() }).optional()
      })
    ),
    video: z.string().optional(),
    type: z.string().optional(),
    firstComment: z.string(),
    locationId: z.string().optional(),
    locationAccountId: z.string().optional(),
    location: z.string().optional(),
    link: z.string().optional(),
    article: z.record(z.string(), z.string()).optional()
  })
})

export type MediaUrl = (job: Job, asset: string, crop?: { x: number; y: number; zoom: number }) => string

export function publicationRequest(job: Job, mediaUrl: MediaUrl) {
  const { content, workspaceId } = snapshot.parse(JSON.parse(job.content))
  const platform = platformByName.get(job.platform)

  if (!platform || content.platform !== job.platform || workspaceId !== job.workspaceId) {
    throw new Error("Destination mismatch")
  }

  const photos = content.media.map(({ asset, alt, crop }) => ({
    type: "image",
    url: https.parse(mediaUrl(job, asset, crop)),
    altText: alt || undefined
  }))

  if (content.format === "Article") {
    const article = content.article

    if (
      !sites.includes(job.platform) ||
      !article?.blogId ||
      article.accountId !== job.destination ||
      content.video ||
      photos.length > 1
    ) {
      throw new Error("Choose a blog for this account.")
    }

    const { blogId, slug, tags, author, authorId, excerpt, seoTitle, seoDescription } = article
    const image = photos[0]

    const body = {
      title: content.title,
      bodyHtml: articleHtml(content.text),
      isPublished: true,
      handle: slug || undefined,
      author: (platform === "shopify" ? author : authorId) || undefined,
      excerpt: excerpt || undefined,
      tags: tags
        ?.split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      image: image ? { url: image.url, altText: image.altText } : undefined,
      seo:
        supportsSeo(job.platform) && (seoTitle || seoDescription)
          ? { title: seoTitle || undefined, description: seoDescription || undefined }
          : undefined
    }

    return { platform, blogId, path: "blogs/" + encodeURIComponent(blogId) + "/articles", body }
  }

  if (sites.includes(job.platform)) {
    throw new Error("Choose a social account.")
  }

  if (content.locationAccountId && content.locationAccountId !== job.destination) {
    throw new Error("Location account mismatch")
  }

  const story = platform === "instagram" && content.type === "Story"

  const platformOptions = {
    firstComment: content.firstComment || undefined,
    contentType: story ? "story" : undefined,
    title: platform === "youtube" ? content.title : undefined,
    locationId:
      !story && (platform === "instagram" || (platform === "tiktok" && content.video)) ? content.locationId : undefined,
    locationName: platform === "tiktok" && content.video && content.locationId ? content.location : undefined,
    callToAction:
      platform === "googlebusiness" && content.link ? { type: "LEARN_MORE", url: https.parse(content.link) } : undefined
  }

  const mediaItems = content.video ? [{ type: "video", url: https.parse(mediaUrl(job, content.video)) }] : photos

  const body = {
    content: content.text,
    mediaItems: mediaItems.length ? mediaItems : undefined,
    platforms: [
      {
        platform,
        accountId: job.destination,
        platformOptions: Object.values(platformOptions).some(Boolean) ? platformOptions : undefined
      }
    ],
    externalId: job.attempt,
    publishNow: true
  }

  return { platform, path: "posts", body }
}
