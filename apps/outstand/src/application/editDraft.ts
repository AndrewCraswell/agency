import { z } from "zod"
import { isVideoSource } from "../domain/media.ts"
import { postSchema, type Organization } from "../domain/model.ts"
import { resourceId } from "./deliveryPolicy.ts"
import type { OrganizationService } from "./organization"
import { failure, type Snapshot } from "./ports.ts"
import { savePost, validatePost } from "./savePost.ts"

export const draftChanges = z
  .strictObject({
    title: postSchema.shape.title.optional(),
    body: postSchema.shape.body.optional(),
    assetIds: z.array(resourceId).max(10).optional()
  })
  .refine((input) => Object.keys(input).length > 0)

function assetsFor(organization: Organization, workspaceId: string, ids: string[]) {
  const assets = organization.media.filter((asset) => asset.workspaceId === workspaceId && ids.includes(asset.id))

  if (assets.length !== ids.length || assets.some((asset) => isVideoSource(asset.src))) {
    return
  }

  return assets
}

export async function editDraft(
  service: OrganizationService,
  state: Snapshot,
  id: string,
  changes: z.infer<typeof draftChanges>
) {
  const document = structuredClone(service.project(state.document))
  const current = document.posts.find((p) => p.id === id)

  if (!current || current.status !== "Draft") {
    return failure("conflict")
  }

  const { assetIds, ...fields } = changes
  const post = { ...current, ...fields }

  if (assetIds) {
    const assets = assetsFor(document, post.workspaceId, assetIds)

    if (!assets || post.video || post.variants.videoSrc) {
      return failure("invalid", "Choose images from this client’s library.")
    }

    const [first, ...gallery] = assetIds

    if (first !== post.asset) {
      post.alt = assets.find((asset) => asset.id === first)?.alt ?? ""
    }

    post.asset = first ?? ""
    post.gallery = gallery
  }

  const issue = validatePost(post, false)

  if (issue) {
    return failure("invalid", issue)
  }

  const saved = savePost(document, post, false)

  if (saved.revision === current.revision) {
    return { post: saved, revision: state.revision }
  }

  const result = await service.apply(state, document, state.revision)

  return "failure" in result ? result : { post: saved, revision: result.revision }
}
