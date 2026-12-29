import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import { DecisionRefusedError } from "@better-apps/refracto/decisionRefused"
import { hashBytes } from "@better-apps/refracto/hash"
import type { Picture } from "@better-apps/refracto/review/model"
import type { SavedMessage } from "@better-apps/refracto/review/schemas"

const FOLDER = "comments/"

/** Where the page finds the pictures of comments, inside a project. */
const ADDRESS = "/api/comment-pictures/"
const FILE = /^[\da-f]{64}\.(png|webp|jpeg)$/

const NOT_A_PICTURE = "This isn’t a picture that Refracto can show. Use a PNG, WebP, or JPEG file."

type SavedPicture = SavedMessage["pictures"][number]

/**
 * Finds out what a file really is. Everything else is refused, because the dashboard's own address shows it to other people,
 * and an SVG file could run code there.
 */
function findType(bytes: Buffer): "jpeg" | "png" | "webp" | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "png"
  }

  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") {
    return "webp"
  }

  return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? "jpeg" : null
}

/** Keeps the pictures that people put into comments, next to the project's other files. */
export function commentPictures(objects: ObjectStore, projectAddress: string) {
  return {
    async save({ url, ...picture }: Picture): Promise<SavedPicture> {
      const bytes = Buffer.from(url.slice(url.indexOf(",") + 1), "base64")
      const type = findType(bytes)

      if (!type) {
        throw new DecisionRefusedError(NOT_A_PICTURE)
      }

      const file = `${hashBytes(bytes)}.${type}`

      if (!(await objects.has(FOLDER + file))) {
        await objects.write(FOLDER + file, bytes, { contentType: `image/${type}`, isImmutable: true })
      }

      return { ...picture, file }
    },
    describe: ({ file, ...picture }: SavedPicture): Picture => ({
      ...picture,
      url: `${projectAddress}${ADDRESS}${file}`
    }),
    /** Returns null for every other address. */
    async open({ method, url }: Request): Promise<Response | null> {
      const { pathname } = new URL(url)

      if (method !== "GET" || !pathname.startsWith(ADDRESS)) {
        return null
      }

      const file = pathname.slice(ADDRESS.length)
      const [, type] = FILE.exec(file) ?? []
      const stored = type ? await objects.read(FOLDER + file) : null

      return stored
        ? new Response(new Uint8Array(stored.bytes), {
            headers: {
              // Only whoever can open the project may see it.
              "cache-control": "private, max-age=31536000, immutable",
              "content-type": `image/${type}`,
              "x-content-type-options": "nosniff"
            }
          })
        : new Response("There is no picture at this address.", { status: 404 })
    }
  }
}
