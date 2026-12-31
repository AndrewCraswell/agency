import { CommandError } from "@better-apps/refracto/commandError"
import { captureKey } from "@better-apps/refracto/contracts/captureMode"
import type { Box, RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { hasPicture } from "@better-apps/refracto/engine/gate"
import { findByName } from "../decide.ts"
import type { OpenComments, Place } from "./openComments.ts"

const WHOLE: Box = [0, 0, 1, 1]

/** Finds what a comment is about: a story in one mode, and maybe a spot or an area of its picture. */
export function readPlace({ run, options }: OpenComments, story: string, at: string | undefined): Place {
  const results = findByName(run.results, [story], { run: "This run", options })
  // People see what changed first, so a comment belongs there.
  const result = results.find((one) => hasPicture(one, "changed") || hasPicture(one, "new")) ?? results[0]!
  const place = { changeId: result.storyId, shotId: result.mode, part: null }

  return at === undefined ? { ...place, x: 0, y: 0, area: WHOLE } : { ...place, ...readSpot(run, result, at) }
}

/** Reads `24,16` for a spot, and `24,16,200,40` for an area, in pixels from the top left of the picture. */
export function readSpot(
  run: RunRecord,
  story: Pick<StoryResult, "mode" | "storyId">,
  at: string
): Pick<Place, "area" | "x" | "y"> {
  const numbers = at.split(",").map((text) => (text.trim() === "" ? Number.NaN : Number(text)))
  const [left = 0, top = 0, width, height] = numbers

  if (![2, 4].includes(numbers.length) || numbers.some((number) => !(number >= 0))) {
    throw invalid("--at needs a spot such as 24,16, or an area such as 24,16,200,40.")
  }

  const size = findPictureSize(run, story)

  if (!size) {
    throw invalid(`${captureKey(story.storyId, story.mode)} has no picture in this run, so --at doesn't work for it.`)
  }

  const [pictureWidth, pictureHeight] = size

  if (left + (width ?? 0) > pictureWidth || top + (height ?? 0) > pictureHeight) {
    throw invalid(`--at is outside of the picture, which is ${pictureWidth} pixels wide and ${pictureHeight} high.`)
  }

  const [x, y] = [left / pictureWidth, top / pictureHeight]

  return {
    x,
    y,
    area: width === undefined || height === undefined ? null : [x, y, width / pictureWidth, height / pictureHeight]
  }
}

/** Finds the size of the newest picture of a story. */
export function findPictureSize(
  { results, pictureSizes = {} }: RunRecord,
  { storyId, mode }: Pick<StoryResult, "mode" | "storyId">
): readonly [width: number, height: number] | null {
  const result = results.find((one) => one.storyId === storyId && one.mode === mode)
  const image = result?.outcome.status === "captured" ? result.outcome.visual.image : result?.baseline?.image

  return (image && pictureSizes[image]) || null
}

const invalid = (message: string) => new CommandError(message, { code: "invalidOption" })
