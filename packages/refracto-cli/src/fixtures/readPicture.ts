import type { Pixels } from "../terminal/scalePicture.ts"

/** Reads a picture for a story. Commands read PNG files with Node, which a browser can't. */
export async function readPicture(url: string): Promise<Pixels> {
  const response = await fetch(url)
  const picture = await createImageBitmap(await response.blob())
  const { width, height } = picture
  const context = new OffscreenCanvas(width, height).getContext("2d")!
  context.drawImage(picture, 0, 0)

  return { width, height, data: context.getImageData(0, 0, width, height).data }
}
