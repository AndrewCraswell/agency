import type { Box, Mode, Picture } from "../../../../../../review/model.ts"
import { findCardFrame } from "../../../../../shared/frame.ts"

/** Screens below this width are phones. */
export const PHONE_WIDTH = 600
const LARGE_WIDTH = 1500

export interface StoryFit {
  /** The part of the picture to show. */
  frame: Box
  /** How much of the screen's width it gets, as a percentage. */
  share: number
  /** The picture is all that was on the screen, so nothing goes around it. */
  coversScreen: boolean
}

/** Finds how a story fits on a small drawing of the screen it was captured on. */
export function fitStory({ width, height }: Pick<Mode, "height" | "width">, picture: Picture): StoryFit {
  if (picture.width >= width && picture.height >= height) {
    return { frame: [0, 0, picture.width, height], share: 100, coversScreen: true }
  }

  return { frame: findCardFrame([picture]), share: pickShare(width, height), coversScreen: false }
}

/** A story alone gets more of the screen than in reality, so that people can recognize it. */
function pickShare(width: number, height: number): number {
  if (width < PHONE_WIDTH) {
    return 100
  }

  if (height > width) {
    return 94
  }

  return width > LARGE_WIDTH ? 62 : 86
}
