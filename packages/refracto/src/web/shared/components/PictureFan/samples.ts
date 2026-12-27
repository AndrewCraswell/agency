import type { Picture } from "../../../../review/model.ts"
import buttonPair from "../../assets/button-pair.png"
import calendarOpen from "../../assets/calendar-open.png"
import cardElevatedDark from "../../assets/card-elevated-dark.png"
import cardElevated from "../../assets/card-elevated.png"
import carouselDefault from "../../assets/carousel-default.png"
import checkboxChecked from "../../assets/checkbox-checked.png"
import dialogDefault from "../../assets/dialog-default.png"
import dropdownOpen from "../../assets/dropdown-open.png"
import listDefault from "../../assets/list-default.png"
import menuNested from "../../assets/menu-nested.png"
import navDefault from "../../assets/nav-default.png"
import personaDefault from "../../assets/persona-default.png"
import popoverOpen from "../../assets/popover-open.png"
import ratingDefault from "../../assets/rating-default.png"
import sliderDefault from "../../assets/slider-default.png"
import switchChecked from "../../assets/switch-checked.png"
import tableDefault from "../../assets/table-default.png"
import tabsVertical from "../../assets/tabs-vertical.png"
import toastSuccess from "../../assets/toast-success.png"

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
  calendar: sample(calendarOpen, 268, 268),
  card: sample(cardElevated, 308, 218),
  carousel: sample(carouselDefault, 416, 138),
  checkbox: sample(checkboxChecked, 194, 112),
  darkCard: sample(cardElevatedDark, 308, 218),
  dialog: sample(dialogDefault, 488, 218),
  dropdown: sample(dropdownOpen, 298, 224),
  list: sample(listDefault, 248, 179),
  menu: sample(menuNested, 319, 253),
  nav: sample(navDefault, 228, 168),
  persona: sample(personaDefault, 185, 82),
  popover: sample(popoverOpen, 251, 166),
  rating: sample(ratingDefault, 188, 76),
  slider: sample(sliderDefault, 248, 80),
  switch: sample(switchChecked, 178, 84),
  table: sample(tableDefault, 428, 183),
  tabs: sample(tabsVertical, 208, 176),
  toast: sample(toastSuccess, 340, 120)
}

export type SampleName = keyof typeof samples
