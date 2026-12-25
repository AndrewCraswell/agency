export function isVideoSource(src: string) {
  return /^\/(?:art\/[\w-]+|api\/(?:guest\/)?media\/[a-f0-9-]{36})\.(?:mp4|webm)$/.test(src)
}

export const mediaTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["video/mp4", "mp4"],
  ["video/webm", "webm"]
])

export const imageLimit = 1_500_000
export const videoLimit = 25_000_000
export const imageSourceLimit = 25_000_000

export class InvalidMedia extends Error {}

export function mediaError(mime: string, size: number, stage: "source" | "storage") {
  if (!mediaTypes.has(mime)) {
    return "Choose a JPG, PNG, WebP, MP4 or WebM file."
  }

  if (!size) {
    return "Choose a file that isn’t empty."
  }

  if (mime.startsWith("video/")) {
    return size > videoLimit ? "Choose a video up to 25 MB." : ""
  }

  const limit = stage === "source" ? imageSourceLimit : imageLimit

  return size > limit ? "Choose an image up to " + limit / 1_000_000 + " MB." : ""
}

// A short seek requests the first frame, even when the browser preloads metadata only.
export function videoThumbnail(src: string) {
  return src + "#t=0.1"
}
