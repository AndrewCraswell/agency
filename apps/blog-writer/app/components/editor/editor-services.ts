/**
 * Browser-side calls the article editor makes to the `/app/editor` resource route.
 *
 * These live apart from the components so the editor takes them as props and stays renderable in tests and
 * Storybook without a router. Shopify's App Bridge wraps `window.fetch` in the embedded admin, so the session
 * token travels with each request without any handling here.
 */

import { z } from "zod"
import { pickShopifyImage } from "../../lib/shopify-file-picker"

/** Mirrors `LinkableResource` in the workspace repository; kept local so no `.server` module reaches the browser. */
const linkableResource = z.object({
  resourceId: z.string(),
  resourceType: z.enum(["product", "collection", "blog", "article", "page"]),
  title: z.string(),
  url: z.string()
})

export type LinkableResource = z.infer<typeof linkableResource>

const editorEndpoint = "/app/editor"

const genericFailure = "Something went wrong. Try again."

async function readMessage(response: Response) {
  try {
    const result = z.object({ message: z.string().min(1) }).safeParse(await response.json())

    if (result.success) {
      return result.data.message
    }
  } catch {
    // A non-JSON body means an unexpected failure, which the generic message already covers.
  }

  return genericFailure
}

export async function searchLinkableResources(term: string, signal?: AbortSignal): Promise<LinkableResource[]> {
  const response = await fetch(`${editorEndpoint}?term=${encodeURIComponent(term)}`, { signal })

  if (!response.ok) {
    return []
  }

  const payload = z.object({ resources: z.array(linkableResource) }).safeParse(await response.json())

  return payload.success ? payload.data.resources : []
}

/**
 * Opens the admin's file picker and resolves the chosen file to an address the storefront can serve.
 * Resolves to `null` when the merchant closes the picker without choosing anything.
 */
export async function pickEditorImage(): Promise<{ url: string; altText: string } | { error: string } | null> {
  const picked = await pickShopifyImage()

  if (picked === null || "error" in picked) {
    return picked
  }

  const body = new FormData()
  body.set("intent", "resolveImage")
  body.set("imageId", picked.imageId)
  const response = await fetch(editorEndpoint, { method: "POST", body })

  if (!response.ok) {
    return { error: await readMessage(response) }
  }

  const payload = z.object({ url: z.string(), altText: z.string().default("") }).safeParse(await response.json())

  return payload.success ? payload.data : { error: genericFailure }
}

export async function rewriteEditorText(
  text: string,
  instruction: string
): Promise<{ text: string } | { error: string }> {
  const body = new FormData()
  body.set("intent", "rewriteText")
  body.set("text", text)
  body.set("instruction", instruction)
  const response = await fetch(editorEndpoint, { method: "POST", body })

  if (!response.ok) {
    return { error: await readMessage(response) }
  }

  const payload = z.object({ text: z.string() }).safeParse(await response.json())

  return payload.success ? payload.data : { error: genericFailure }
}
