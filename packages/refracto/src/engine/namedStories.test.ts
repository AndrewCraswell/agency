import { expect, it } from "vite-plus/test"
import { planCaptures } from "./capturePlan.ts"
import { pickNamedStories } from "./namedStories.ts"

const viewport = { width: 400, height: 300 }

const plan = planCaptures(
  ["button--primary", "button--secondary", "card--with-image"].map((id) => ({
    id,
    title: id,
    name: "",
    file: null,
    hasTest: false
  })),
  { light: { viewport }, dark: { viewport } }
)

const pick = (...names: string[]) => pickNamedStories(plan, names).map(({ key }) => key)

it("picks every mode of a story, or only the one in the name, and none twice", () => {
  expect(pick("card--with-image/dark", "button--primary", "button--primary/light")).toEqual([
    "button--primary/dark",
    "button--primary/light",
    "card--with-image/dark"
  ])
})

it("names the closest stories for each name that fits nothing", () => {
  expect(() => pick("button--primary", "buton--primary", "tooltip")).toThrow(
    "This Storybook has no story to capture named buton--primary. Did you mean button--primary or button--secondary?\n" +
      "This Storybook has no story to capture named tooltip. Use a story ID, such as button--primary."
  )
  expect(() => pick("buton--primary/dark")).toThrow("Did you mean button--primary/dark or ")
  expect(() => pick("Button/Primary")).toThrow("Did you mean button--primary")
})

it("names the modes of a story when only the mode is wrong", () => {
  expect(() => pick("button--primary/drak")).toThrow("button--primary has no mode named drak. It has dark, light.")
})
