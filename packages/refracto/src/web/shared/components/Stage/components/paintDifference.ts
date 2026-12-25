import type { Box, Picture } from "../../../../../review/model.ts"

export interface DifferenceOptions {
  before: Picture
  after: Picture
  /** The part of the pictures to paint. */
  frame: Box
  sensitivity: number
}

const MARK = [216, 0, 132] as const

/** The least that a pixel's colors can differ by and still count, at full sensitivity. */
const LOWEST_LIMIT = 5
const LIMIT_STEP = 2.3

/** How much of the original picture shows through behind the marks. */
const PICTURE_SHARE = 0.26

/** Colors every pixel that differs, and fades the rest of the picture. Nothing in an ignored area counts. */
export async function paintDifference(
  canvas: HTMLCanvasElement,
  { before, after, frame, sensitivity }: DifferenceOptions,
  signal: AbortSignal
): Promise<void> {
  const images = await Promise.all([loadImage(before.url), loadImage(after.url)]).catch(() => null)
  const context = canvas.getContext("2d", { willReadFrequently: true })

  if (!images || !context || signal.aborted) {
    return
  }

  const { scale } = after

  const toPixels = ([boxLeft, boxTop, boxWidth, boxHeight]: Box): Box => [
    boxLeft * scale,
    boxTop * scale,
    boxWidth * scale,
    boxHeight * scale
  ]

  const [left, top, width, height] = toPixels(frame)
  canvas.width = width
  canvas.height = height

  const place = (size: Pick<Picture, "height" | "width">) => toPixels([-frame[0], -frame[1], size.width, size.height])

  const paint = ({ page }: Picture, image: HTMLImageElement) => {
    context.fillStyle = after.background
    context.fillRect(0, 0, width, height)

    if (page) {
      paintRest(context, image, place(page))
    }

    context.drawImage(image, -left, -top)
  }

  const paper = readPaper(context, after.background)
  paint(after, images[1])
  const output = context.getImageData(0, 0, width, height)
  paint(before, images[0])

  if (before.page || after.page) {
    clearUnshared(context, place(before), place(after))
  }

  for (const [areaLeft, areaTop, areaWidth, areaHeight] of (after.ignored ?? []).map(toPixels)) {
    // The picture before can still show the element, so it gets what the other one has there.
    context.putImageData(output, 0, 0, areaLeft - left, areaTop - top, areaWidth, areaHeight)
  }

  const { data: old } = context.getImageData(0, 0, width, height)
  const limit = LOWEST_LIMIT + (100 - sensitivity) * LIMIT_STEP
  const { data } = output

  for (let index = 0; index < data.length; index += 4) {
    const red = data[index]!
    const green = data[index + 1]!
    const blue = data[index + 2]!

    // What was cleared differs by more than any limit, because everything else is opaque.
    const difference =
      Math.abs(old[index]! - red) +
      Math.abs(old[index + 1]! - green) +
      Math.abs(old[index + 2]! - blue) +
      Math.abs(old[index + 3]! - data[index + 3]!)

    const gray = red * 0.3 + green * 0.59 + blue * 0.11

    for (const channel of [0, 1, 2] as const) {
      data[index + channel] =
        difference > limit ? MARK[channel] : gray * PICTURE_SHARE + paper[channel] * (1 - PICTURE_SHARE)
    }
  }

  context.putImageData(output, 0, 0)
}

/** Repeats the last row and column of a picture up to the end of its page. */
function paintRest(context: CanvasRenderingContext2D, image: HTMLImageElement, [left, top, width, height]: Box) {
  const lastX = image.naturalWidth - 1
  const lastY = image.naturalHeight - 1
  context.drawImage(image, lastX, 0, 1, lastY + 1, left + lastX, top, width - lastX, lastY + 1)
  context.drawImage(image, 0, lastY, lastX + 1, 1, left, top + lastY, lastX + 1, height - lastY)
  context.drawImage(image, lastX, lastY, 1, 1, left + lastX, top + lastY, width - lastX, height - lastY)
}

/** Clears what only one of two pictures has. Both go on to the end of the page, which hides that one of them is larger. */
function clearUnshared(
  context: CanvasRenderingContext2D,
  [left, top, oldWidth, oldHeight]: Box,
  [, , width, height]: Box
) {
  const right = left + Math.min(oldWidth, width)
  const bottom = top + Math.min(oldHeight, height)
  context.clearRect(right, top, Math.abs(width - oldWidth), width > oldWidth ? height : oldHeight)
  context.clearRect(left, bottom, height > oldHeight ? width : oldWidth, Math.abs(height - oldHeight))
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = url
  await image.decode()

  return image
}

/** Lets the browser turn any CSS color into numbers. */
function readPaper(context: CanvasRenderingContext2D, color: string): readonly [number, number, number] {
  context.fillStyle = color
  context.fillRect(0, 0, 1, 1)
  const [red = 255, green = 255, blue = 255] = context.getImageData(0, 0, 1, 1).data

  return [red, green, blue]
}
