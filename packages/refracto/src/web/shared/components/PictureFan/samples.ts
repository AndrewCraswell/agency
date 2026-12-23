import type { Picture } from "../../../../review/model.ts"
import buttonPair from "../../assets/button-pair.png"
import cardElevated from "../../assets/card-elevated.png"
import dialogDefault from "../../assets/dialog-default.png"
import dropdownOpen from "../../assets/dropdown-open.png"
import tabsVertical from "../../assets/tabs-vertical.png"

const sample = (url: string, width: number, height: number): Picture => ({
  url,
  width,
  height,
  scale: 2,
  background: "#ffffff"
})

/** Pictures that ship with the app, for pages that have none of the project's own to show. */
export const samples = {
  buttons: sample(buttonPair, 372, 120),
  card: sample(cardElevated, 308, 218),
  dialog: sample(dialogDefault, 488, 218),
  dropdown: sample(dropdownOpen, 298, 224),
  tabs: sample(tabsVertical, 208, 176)
}

export type SampleName = keyof typeof samples
