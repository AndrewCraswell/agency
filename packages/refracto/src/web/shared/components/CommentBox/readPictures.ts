import type { Picture } from "../../../../review/model.ts"

/** A larger picture is made smaller, because it travels inside the message. */
const MOST_PIXELS = 1600

/** Turns files that someone picked into pictures for a message. Files that aren't pictures are left out. */
export async function readPictures(files: Iterable<File>): Promise<Picture[]> {
  const pictures = await Promise.all([...files].map(readPicture))

  return pictures.filter((picture) => picture !== null)
}

async function readPicture(file: File): Promise<Picture | null> {
  try {
    const image = await createImageBitmap(file)
    const scale = Math.min(1, MOST_PIXELS / Math.max(image.width, image.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(image.width * scale)
    canvas.height = Math.round(image.height * scale)
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height)

    return {
      url: canvas.toDataURL("image/webp", 0.9),
      width: canvas.width,
      height: canvas.height,
      scale: 1,
      background: "transparent"
    }
  } catch {
    // The browser can't read it, so it isn't a picture.
    return null
  }
}
