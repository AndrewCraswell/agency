import { omit } from "es-toolkit"
import type { StoryResult } from "../../contracts/runRecord.ts"
import type { StoredLook } from "../../engine/storedLook.ts"
import type { Box, Picture } from "../model.ts"

type Pair<T> = Readonly<Record<"after" | "before", T | null>>

export interface ShotPictures {
  /** With everything that the story shows. */
  whole: Pair<Picture>
  /** Without the elements that the story ignores. These are the ones to compare. */
  compared: Pair<Picture>
  /** Where those elements were, in either picture. */
  ignored: readonly Box[]
  /** There is an approved picture to compare with, but it isn't on this computer. */
  isBeforeMissing: boolean
}

export async function findPictures(
  result: StoryResult,
  findPicture: (hash: string) => Promise<Picture | null>
): Promise<ShotPictures> {
  const { before, after } = findLooks(result)
  const ignored = [before, after].flatMap((look) => look?.ignored?.areas ?? [])
  const find = async (look: StoredLook | null) => look && findPicture(look.image)
  const findCompared = async (look: StoredLook) => {
    const picture = await findPicture(look.ignored?.image ?? look.image)

    // Only lists need a small copy, and they show the whole picture.
    return picture && growPage({ ...omit(picture, ["previewUrl"]), ignored: look.ignored?.areas }, ignored)
  }
  const [wholeBefore, wholeAfter] = await Promise.all([find(before), find(after)])
  const whole = { before: wholeBefore, after: wholeAfter }
  const compared =
    ignored.length > 0
      ? { before: before && (await findCompared(before)), after: after && (await findCompared(after)) }
      : whole

  return { whole, compared, ignored, isBeforeMissing: before !== null && compared.before === null }
}

/**
 * Makes room for ignored elements that made the page larger than the picture. Both pictures get the same room, because the
 * size of those elements isn't a change.
 */
function growPage(picture: Picture, ignored: readonly Box[]): Picture {
  const width = Math.max(picture.width, ...ignored.map(([left, , areaWidth]) => left + areaWidth))
  const height = Math.max(picture.height, ...ignored.map(([, top, , areaHeight]) => top + areaHeight))

  return width > picture.width || height > picture.height ? { ...picture, page: { width, height } } : picture
}

/** Finds the images to compare. Without an approved one there is no `before`. */
export function findLooks({ baseline, outcome }: StoryResult): Pair<StoredLook> {
  const approve = (image: string) => ({ image, ignored: baseline?.ignored })

  if (outcome.status !== "captured") {
    return {
      before: baseline?.image ? approve(baseline.image) : null,
      after: outcome.status === "failed" && outcome.image ? { image: outcome.image } : null
    }
  }

  const { ignored, visual } = outcome
  const after = { image: visual.image, ignored }

  if (visual.status === "new") {
    return { before: visual.previous, after }
  }

  return { before: visual.status === "changed" ? approve(visual.baseline) : after, after }
}
