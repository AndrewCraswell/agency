import type { Box, Picture } from "../../../../review/model.ts"
import { samples } from "../../../shared/components/PictureFan/samples.ts"
import buttonPrimary from "../assets/button-primary.png"
import dialogBefore from "../assets/dialog-before.png"
import dialogFocus from "../assets/dialog-focus.png"
import menuFocus from "../assets/menu-focus.png"
import popoverFocus from "../assets/popover-focus.png"
import popoverOpen from "../assets/popover-open.png"
import rating from "../assets/rating.png"
import splitButton from "../assets/split-button.png"

export interface Sample {
  picture: Picture
  /** What changed in it. */
  areas: readonly Box[]
}

function sample(url: string, [width, height]: readonly [number, number], areas: readonly Box[]): Sample {
  return { picture: { url, width, height, scale: 2, background: "#ffffff" }, areas }
}

/** A change to a dialog, before and after, that shows what a setting does. */
export const dialogChange = {
  before: { ...samples.dialog, url: dialogBefore },
  after: samples.dialog,
  areas: [
    [229, 137, 77.5, 31.5],
    [321.5, 137, 117, 31.5]
  ] satisfies Box[],
  /** The dialog itself, without the space around it. */
  frame: [22, 20, 444, 176] satisfies Box
}

/** Pictures for the emails that a project hasn't sent yet. */
export const mailSamples = {
  dialog: { picture: dialogChange.after, areas: dialogChange.areas },
  button: sample(buttonPrimary, [154, 80], [[24, 24, 106, 32]]),
  popover: sample(
    popoverOpen,
    [251, 166],
    [
      [77, 24, 96, 32],
      [24, 64, 202.3, 78]
    ]
  ),
  dialogFocus: sample(dialogFocus, [488, 206], [[343, 125, 96, 32]]),
  popoverFocus: sample(popoverFocus, [251, 166], [[24, 64, 202.3, 78]]),
  menuFocus: sample(menuFocus, [186, 224], [[29, 61, 128, 32]]),
  splitButton: sample(splitButton, [168, 80], [[24, 24, 120, 32]]),
  rating: sample(rating, [188, 76], [[27, 27.5, 133.5, 20.5]])
}
