import type { ObjectStore } from "../contracts/objectStore.ts"

/** What a farm's address offers for its files. It has no list, because nothing needs one. */
export type FarmObjects = Omit<ObjectStore, "list">

export type Send = (path: string, request?: RequestInit) => Promise<Response>

/** The path of a file below a farm's address. */
export const objectPath = (key: string) => `/objects/${key}`

/** Reads and writes the files of a farm through its address. */
export function httpObjects(name: string, send: Send): FarmObjects {
  return {
    name,
    async has(key) {
      const response = await send(objectPath(key), { method: "HEAD" })

      return isFound(response)
    },
    async read(key, length) {
      const headers: HeadersInit = length === undefined ? {} : { range: `bytes=0-${length - 1}` }
      const response = await send(objectPath(key), { headers })

      return isFound(response) ? { bytes: await response.bytes(), version: response.headers.get("etag") ?? "" } : null
    },
    async write(key, bytes, { contentType }) {
      const response = await send(objectPath(key), {
        method: "PUT",
        headers: { "content-type": contentType },
        body: Buffer.from(bytes)
      })

      // Whoever needs the file later would only see that it's missing, and not why.
      if (!response.ok) {
        throw problemWith(response)
      }

      return true
    }
  }
}

function isFound(response: Response): boolean {
  if (!response.ok && response.status !== 404) {
    throw problemWith(response)
  }

  return response.ok
}

const problemWith = ({ status }: Response) =>
  new Error(`The farm couldn't use one of its files. It answered with ${status}.`)
