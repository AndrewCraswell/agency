import { z } from "zod"
import { compressText } from "../compressedText.ts"
import type { RunStore } from "../contracts/recordStore.ts"
import { projectPath } from "../farm/projectPath.ts"
import { rendererManifest } from "./manifests.ts"
import type { ProjectPlace } from "./projectObjects.ts"

export const MAX_PUBLICATION = 12 * 1024 * 1024
export const MAX_LOOKUP = 8192
export const imageKeys = z.array(z.string().regex(/^[a-f0-9]{64}$/)).max(MAX_LOOKUP)

export function deployedRenderer(json: string, image: string | undefined) {
  const manifest = rendererManifest.parse(JSON.parse(json))

  if (!image?.endsWith("@" + manifest.digest)) {
    throw new Error("The renderer manifest does not match the farm image.")
  }

  return manifest
}

export function reviewPublisher({ address, key, ...place }: ProjectPlace & { address: string; key: string }) {
  const endpoint = new URL(address)

  if (endpoint.protocol !== "https:" || !key) {
    throw new Error("Provide a secure publisher URL and a publishing key.")
  }

  async function send(path: string, body: Uint8Array<ArrayBuffer>) {
    const response = await fetch(endpoint.origin + projectPath(place) + path, {
      method: "POST",
      redirect: "error",
      headers: { authorization: "Bearer " + key },
      body
    })

    if (!response.ok) {
      throw new Error(`The Refracto publisher returned HTTP ${response.status}.`)
    }
  }

  const publishReview: NonNullable<RunStore["publishReview"]> = async (head, read) => {
    const header = JSON.stringify(head)
    let size = Buffer.byteLength(header) + 4
    const pages: string[] = []

    for await (const slice of read()) {
      const json = JSON.stringify(slice.results)
      size += Buffer.byteLength(json) + 1

      if (size > MAX_PUBLICATION) {
        return false
      }

      pages.push(json)
    }

    await send("/publish", await compressText("[" + header + ",[" + pages.join(",") + "]]"))

    return true
  }

  return {
    publishReview,
    async retire(hashes: string[]) {
      for (let i = 0; i < hashes.length; i += MAX_LOOKUP) {
        await send("/retire", new TextEncoder().encode(JSON.stringify(hashes.slice(i, i + MAX_LOOKUP))))
      }
    }
  }
}
