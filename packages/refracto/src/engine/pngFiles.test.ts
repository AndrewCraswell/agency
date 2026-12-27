import { crc32 } from "node:zlib"
import { PNG, type PNGOptions } from "pngjs"
import { describe, expect, it } from "vite-plus/test"
import { readPng, writeDifference } from "./pngFiles.ts"

const [WIDTH, HEIGHT] = [23, 17]

/** Where the type of colors is in a file, and where the header with it ends. */
const [COLOR_TYPE, HEADER_END] = [25, 29]

/** The length of the part that ends every file. */
const END_LENGTH = 12

/** Colors that are different everywhere, with a few plain rows. */
function createPicture(options: PNGOptions = {}): Buffer {
  const picture = new PNG({ width: WIDTH, height: HEIGHT })
  picture.data.forEach((_, index) => {
    picture.data[index] = index % (WIDTH * 4 * 5) < WIDTH * 4 ? 200 : (index * index * 7 + index * 31) % 256
  })

  return PNG.sync.write(picture, options)
}

function readWithLibrary(file: Uint8Array) {
  const { width, height, data } = PNG.sync.read(Buffer.from(file))

  return { width, height, data }
}

describe("readPng", () => {
  it.each(
    ([2, 6] as const).flatMap((colorType) =>
      ([0, 1, 2, 3, 4, -1] as const).map((filterType) => ({ colorType, filterType }))
    )
  )("reads the same pixels as the library: $colorType, $filterType", (options) => {
    const file = createPicture(options)

    expect(readPng(file)).toEqual(readWithLibrary(file))
  })

  it.each([
    ["without colors", { colorType: 0 }],
    ["with 16 bits for each color", { bitDepth: 16 }]
  ] as const)("reads a picture %s", (_name, options) => {
    const file = createPicture(options)

    expect(readPng(file)).toEqual(readWithLibrary(file))
  })

  it("reads a picture that is part of other bytes", () => {
    const file = createPicture()
    const bytes = Buffer.concat([Buffer.from([1, 2, 3]), file, Buffer.from([4])])

    expect(readPng(bytes.subarray(3, 3 + file.length))).toEqual(readWithLibrary(file))
  })

  it.each<[name: string, message: string, damage: (file: Buffer) => Buffer]>([
    ["is empty", "finished stream", () => Buffer.alloc(0)],
    ["is something else", "unrecognised content", () => Buffer.from("<svg></svg>")],
    ["ends too early", "finished stream", (file) => file.subarray(0, Math.floor(file.length / 2))],
    ["has all of its pixels, but no end", "finished stream", (file) => file.subarray(0, -END_LENGTH)],
    ["goes on after its end", "unrecognised content", (file) => Buffer.concat([file, Buffer.from([0])])],
    [
      "has a changed byte",
      "unrecognised content",
      (file) => {
        file[Math.floor(file.length / 2)]! += 1

        return file
      }
    ],
    [
      "has fewer pixels than it says",
      "Unrecognised filter type",
      (file) => {
        file[COLOR_TYPE] = 6
        file.writeUInt32BE(crc32(file.subarray(12, HEADER_END)), HEADER_END)

        return file
      }
    ]
  ])("rejects a file that %s", (_name, message, damage) => {
    const file = damage(createPicture({ colorType: 2 }))

    expect(() => readPng(file)).toThrow(message)
  })
})

describe("writeDifference", () => {
  it("writes a gray picture with the changes in their color", () => {
    const [light, white, change] = [
      [230, 230, 230, 255],
      [255, 255, 255, 255],
      [255, 0, 0, 255]
    ]

    const picture = { width: 3, height: 2, data: Buffer.from([light, change, white, change, white, light].flat()) }

    expect(readWithLibrary(writeDifference(picture, [255, 0, 0]))).toEqual(picture)
  })
})
