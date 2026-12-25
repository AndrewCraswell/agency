import { imageLimit, InvalidMedia } from "../domain/media"

function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob)
        } else {
          reject(new InvalidMedia("Couldn’t resize this image. Choose a smaller image."))
        }
      },
      type,
      quality
    )
  })
}

// A canvas would keep only the first frame of an animated WebP or PNG.
async function animated(file: File) {
  const webp = file.type === "image/webp"

  if (!webp && file.type !== "image/png") {
    return false
  }

  const bytes = new DataView(await file.arrayBuffer())
  const decoder = new TextDecoder()
  let offset = webp ? 12 : 8

  while (offset + 8 <= bytes.byteLength) {
    const type = decoder.decode(new Uint8Array(bytes.buffer, webp ? offset : offset + 4, 4))

    if (type === "acTL" || type === "ANIM") {
      return true
    }

    if (type === "IDAT" || type === "VP8 " || type === "VP8L") {
      break
    }

    // RIFF chunks are padded to even boundaries. PNG chunks end in a four-byte CRC.
    const length = bytes.getUint32(webp ? offset + 4 : offset, webp)
    offset += length + (webp ? 8 + (length % 2) : 12)
  }

  return false
}

export async function prepareImage(file: File, signal?: AbortSignal) {
  if (await animated(file)) {
    throw new InvalidMedia("Choose an animated image under 1.5 MB or export it as a video.")
  }

  signal?.throwIfAborted()

  const image = await createImageBitmap(file).catch(() => {
    throw new InvalidMedia("Couldn’t read this image. Choose another file.")
  })

  try {
    const canvas = document.createElement("canvas")
    const context = canvas.getContext("2d")

    if (!context) {
      throw new InvalidMedia("This browser can’t resize images. Choose an image up to 1.5 MB.")
    }

    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp"
    const scale = Math.min(1, 3200 / Math.max(image.width, image.height))

    for (const [factor, quality] of [
      [1, 0.9],
      [1, 0.8],
      [0.8, 0.8],
      [0.6, 0.78],
      [0.45, 0.75]
    ]) {
      signal?.throwIfAborted()
      canvas.width = Math.max(1, Math.round(image.width * scale * factor))
      canvas.height = Math.max(1, Math.round(image.height * scale * factor))
      context.imageSmoothingQuality = "high"
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const blob = await encode(canvas, type, quality)

      if (blob.size <= imageLimit) {
        const name =
          blob.type === file.type ? file.name : file.name.replace(/\.[^.]+$/, "") + "." + blob.type.split("/")[1]

        return new File([blob], name, { type: blob.type })
      }
    }

    throw new InvalidMedia("Couldn’t fit this image under 1.5 MB. Choose a smaller image.")
  } finally {
    image.close()
  }
}
