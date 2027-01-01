import { Buffer } from "node:buffer"
import type { Box } from "../contracts/runRecord.ts"
import { readPictureSize, pictureType } from "../pngSize.ts"

/** Where the dashboard shows the pictures in Refracto's comments. */
export const COMMENT_PICTURES = "/comment/pictures/"

/** Two of them fill the width of a comment on GitHub. */
const WIDTH = 360
const HEIGHT = 150

/** A picture that is still easy to see at this size is shown whole. A larger one is zoomed in on what to look at. */
const SMALLEST_WHOLE = 0.5
const LARGEST_ZOOM = 1.5

/** Some space around what to look at, and between it and its outline. */
const SPACE = 32
const GAP = 6

/** One change often has many parts, such as words. Those closer together than this in the frame share an outline. */
const NEARBY = 96
const MOST_AREAS = 20
const OUTLINE = "#c239b3"
const FRAME = "#8b949e"

export function describeCommentPicture(hash: string, areas: readonly Box[]): string {
  const query = areas
    .slice(0, MOST_AREAS)
    .map((area) => area.map(Math.round).join("-"))
    .join("_")

  return `${COMMENT_PICTURES}${hash}.svg${query && `?areas=${query}`}`
}

/** Reads the address again. Returns null when it isn't one, because anyone can ask for anything. */
export function parseCommentPicture({ pathname, searchParams }: URL): { hash: string; areas: Box[] } | null {
  const [, hash] = /^\/comment\/pictures\/([\da-f]{64})\.svg$/.exec(pathname) ?? []
  const areas = (searchParams.get("areas") ?? "").split("_").slice(0, MOST_AREAS)

  return hash === undefined ? null : { hash, areas: areas.flatMap(parseArea) }
}

function parseArea(text: string): Box[] {
  const [, ...numbers] = /^(\d{1,5})-(\d{1,5})-(\d{1,5})-(\d{1,5})$/.exec(text) ?? []
  const [left, top, width, height] = numbers.map(Number)

  return height === undefined ? [] : [[left!, top!, width!, height]]
}

/** Draws a screenshot in a frame, with an outline around what to look at. All frames have one size, so that they line up. */
export function drawCommentPicture(png: Uint8Array, areas: readonly Box[]): string | null {
  const size = readPictureSize(png)

  if (!size || size.width === 0 || size.height === 0) {
    return null
  }

  const { x, y, scale } = findView(size, areas)

  const outlines = joinNearby(areas, NEARBY / scale).map((area) => {
    const left = Math.max(area[0] - GAP, 1)
    const top = Math.max(area[1] - GAP, 1)
    const right = Math.min(area[0] + area[2] + GAP, size.width - 1)
    const bottom = Math.min(area[1] + area[3] + GAP, size.height - 1)

    return `<rect x="${left}" y="${top}" width="${Math.max(right - left, 0)}" height="${Math.max(bottom - top, 0)}" rx="${GAP}" fill="none" stroke="${OUTLINE}" stroke-width="2" vector-effect="non-scaling-stroke" />`
  })

  // The first corner's color fills the rest of the frame, by stretching a single pixel.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
  <defs>
    <clipPath id="frame"><rect width="${WIDTH}" height="${HEIGHT}" rx="6" /></clipPath>
    <image id="picture" width="${size.width}" height="${size.height}" href="data:${pictureType(png)};base64,${Buffer.from(png).toString("base64")}" />
  </defs>
  <g clip-path="url(#frame)">
    <svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 1 1" preserveAspectRatio="none"><use href="#picture" /></svg>
    <svg width="${WIDTH}" height="${HEIGHT}" viewBox="${x} ${y} ${WIDTH / scale} ${HEIGHT / scale}">
      <use href="#picture" />
      ${outlines.join("\n      ")}
    </svg>
  </g>
  <rect x=".5" y=".5" width="${WIDTH - 1}" height="${HEIGHT - 1}" rx="5.5" fill="none" stroke="${FRAME}" stroke-opacity=".45" />
</svg>
`
}

function findView({ width, height }: { width: number; height: number }, areas: readonly Box[]) {
  const whole = Math.min(WIDTH / width, HEIGHT / height, 1)

  if (whole >= SMALLEST_WHOLE || areas.length === 0) {
    return { x: center(width, WIDTH / whole), y: center(height, HEIGHT / whole), scale: whole }
  }

  const all = areas.reduce(join)
  const closest = Math.min(WIDTH / (all[2] + 2 * SPACE), HEIGHT / (all[3] + 2 * SPACE), LARGEST_ZOOM)
  const scale = Math.max(whole, closest)

  return {
    x: keepInside(all[0] + all[2] / 2, width, WIDTH / scale),
    y: keepInside(all[1] + all[3] / 2, height, HEIGHT / scale),
    scale
  }
}

const center = (size: number, view: number) => (size - view) / 2

/** Where a view around a point starts, without showing more than needed of what is outside the picture. */
function keepInside(middle: number, size: number, view: number): number {
  return size <= view ? center(size, view) : Math.min(Math.max(middle - view / 2, 0), size - view)
}

function joinNearby(areas: readonly Box[], distance: number): Box[] {
  const joined: Box[] = []

  for (const area of areas) {
    let box = area
    let near = joined.findIndex((other) => isNearby(box, other, distance))

    // A larger box can be near to others that the smaller one wasn't.
    while (near !== -1) {
      box = join(box, joined.splice(near, 1)[0]!)
      near = joined.findIndex((other) => isNearby(box, other, distance))
    }

    joined.push(box)
  }

  return joined
}

function isNearby([left, top, width, height]: Box, other: Box, distance: number): boolean {
  return (
    left - distance < other[0] + other[2] &&
    other[0] - distance < left + width &&
    top - distance < other[1] + other[3] &&
    other[1] - distance < top + height
  )
}

function join(one: Box, other: Box): Box {
  const left = Math.min(one[0], other[0])
  const top = Math.min(one[1], other[1])

  return [
    left,
    top,
    Math.max(one[0] + one[2], other[0] + other[2]) - left,
    Math.max(one[1] + one[3], other[1] + other[3]) - top
  ]
}
