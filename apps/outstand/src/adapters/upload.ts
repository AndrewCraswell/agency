import { z } from "zod"
import { type Identity } from "../domain/identity"
import { imageLimit, InvalidMedia, mediaError } from "../domain/media"
import type { Organization } from "../domain/model"
import { prepareImage } from "./prepareImage"
import { scopeHeaders } from "./scope"

export type Asset = Organization["media"][number]

export type Transfer = { phase: "resizing" } | { phase: "uploading"; percent: number }

type UploadOptions = {
  signal?: AbortSignal
  onProgress?: (transfer: Transfer) => void
}

const response = z.object({ src: z.string().regex(/^\/api\/media\/[\w.-]+$/) })

function send(file: File, workspaceId: string, session: Identity | undefined, { signal, onProgress }: UploadOptions) {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const cancel = () => xhr.abort()
    xhr.open("POST", "/api/media?workspaceId=" + encodeURIComponent(workspaceId))
    xhr.responseType = "json"
    xhr.timeout = 120_000

    for (const [key, value] of Object.entries(scopeHeaders(session))) {
      xhr.setRequestHeader(key, value)
    }

    xhr.upload.onprogress = ({ loaded, total, lengthComputable }) => {
      if (lengthComputable && total > 0) {
        onProgress?.({ phase: "uploading", percent: Math.floor((loaded / total) * 100) })
      }
    }

    xhr.onload = () => {
      const result = response.safeParse(xhr.response)

      if (xhr.status === 200 && result.success) {
        resolve(result.data.src)
      } else if (xhr.status === 413 || xhr.status === 415) {
        reject(new InvalidMedia("Check the file’s size and format, then choose another file."))
      } else if (xhr.status === 401) {
        reject(new Error("Your session expired. Open another tab to sign in, then retry the upload."))
      } else if (xhr.status === 403) {
        reject(new Error("Check that you have access to upload files for this client."))
      } else {
        reject(new Error("Couldn’t upload the file. Try again."))
      }
    }

    xhr.onabort = () => reject(new DOMException("Upload canceled", "AbortError"))
    xhr.onerror = () => reject(new Error("Check your connection and try again."))
    xhr.ontimeout = () => reject(new Error("The upload timed out. Try again."))
    xhr.onloadend = () => signal?.removeEventListener("abort", cancel)
    signal?.throwIfAborted()
    signal?.addEventListener("abort", cancel, { once: true })
    xhr.send(file)
  })
}

export async function upload(
  source: File,
  workspaceId: string,
  session?: Identity,
  options: UploadOptions = {}
): Promise<Asset> {
  const problem = mediaError(source.type, source.size, "source")

  if (problem) {
    throw new InvalidMedia(problem)
  }

  options.signal?.throwIfAborted()
  let file = source

  if (source.type.startsWith("image/") && source.size > imageLimit) {
    options.onProgress?.({ phase: "resizing" })
    file = await prepareImage(source, options.signal)
  }

  options.signal?.throwIfAborted()
  options.onProgress?.({ phase: "uploading", percent: 0 })
  const src = await send(file, workspaceId, session, options)

  return { id: crypto.randomUUID(), workspaceId, name: file.name.slice(0, 140), src, alt: "", pinned: false }
}
