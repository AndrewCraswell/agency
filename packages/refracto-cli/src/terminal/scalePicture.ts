/** The pixels of a picture: red, green, blue, and alpha of each. */
export interface Pixels {
  width: number
  height: number
  data: Uint8Array | Uint8ClampedArray
}

/** Red, green, and blue of each pixel. */
export interface ScaledPicture {
  width: number
  height: number
  data: Uint8Array
}

/** A picture that is higher than this many times its space would become too narrow to recognize. */
const MOST_HEIGHT = 1.5

/** With fewer rows, nobody can recognize a picture. */
export const FEWEST_PICTURE_ROWS = 4

/**
 * Makes a picture fit into a space without stretching it. A very high one loses its lower part, because the top of a page
 * says best what it is. The color of its corner fills what is left on the sides.
 */
export function fitPicture(
  picture: Pixels,
  width: number,
  height: number,
  { isWhole = false }: { isWhole?: boolean } = {}
): ScaledPicture {
  const highest = isWhole ? Infinity : findShownHeight(picture, width, height)
  const shownHeight = Math.min(picture.height, highest)
  const scale = Math.min(width / picture.width, height / shownHeight, 1)

  const size = {
    width: Math.max(1, Math.round(picture.width * scale)),
    height: Math.max(1, Math.round(shownHeight * scale))
  }

  const left = Math.floor((width - size.width) / 2)
  const top = Math.floor((height - size.height) / 2)
  const small = shrink(picture, shownHeight, size)
  const data = new Uint8Array(width * height * 3)

  for (let index = 0; index < data.length; index += 3) {
    data.set(small.subarray(0, 3), index)
  }

  for (let y = 0; y < size.height; y += 1) {
    data.set(small.subarray(y * size.width * 3, (y + 1) * size.width * 3), ((top + y) * width + left) * 3)
  }

  return { width, height, data }
}

/** How many rows of a very high picture there is space for. */
export function findShownHeight(picture: Pick<Pixels, "width">, width: number, height: number): number {
  return Math.max(1, Math.round((picture.width * height * MOST_HEIGHT) / width))
}

/** Mixes all pixels that become one. Leaving some out would make thin lines and small text disappear. */
function shrink(picture: Pixels, shownHeight: number, size: { width: number; height: number }): Uint8Array {
  const result = new Uint8Array(size.width * size.height * 3)

  for (let y = 0; y < size.height; y += 1) {
    const [firstRow, lastRow] = findRange(y, size.height, shownHeight)

    for (let x = 0; x < size.width; x += 1) {
      const [firstColumn, lastColumn] = findRange(x, size.width, picture.width)
      const sums = [0, 0, 0]

      for (let row = firstRow; row < lastRow; row += 1) {
        for (let column = firstColumn; column < lastColumn; column += 1) {
          const from = (row * picture.width + column) * 4
          const alpha = picture.data[from + 3]! / 255

          for (let part = 0; part < 3; part += 1) {
            // A page is white where a story draws nothing.
            sums[part]! += picture.data[from + part]! * alpha + 255 * (1 - alpha)
          }
        }
      }

      const count = (lastRow - firstRow) * (lastColumn - firstColumn)
      result.set(
        sums.map((sum) => Math.round(sum / count)),
        (y * size.width + x) * 3
      )
    }
  }

  return result
}

function findRange(index: number, count: number, total: number): [number, number] {
  const first = Math.floor((index * total) / count)

  return [first, Math.max(first + 1, Math.floor(((index + 1) * total) / count))]
}

/** How many rows a picture needs, when it isn't made larger. */
export function countPictureRows(
  picture: { width: number; height: number },
  columns: number,
  character: { width: number; height: number }
): number {
  const scale = Math.min(1, (columns * character.width) / picture.width)

  return Math.max(FEWEST_PICTURE_ROWS, Math.ceil((picture.height * scale) / character.height))
}
