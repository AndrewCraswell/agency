import { expect, it } from "vite-plus/test"
import { findClosestNames } from "./closestNames.ts"

const stories = ["forms-button--primary", "forms-button--secondary", "forms-card--with-image", "menu--open"]

it.each([
  ["a typo", "forms-buton--primary", "forms-button--primary"],
  ["a missing folder", "button--primary", "forms-button--primary"],
  ["a title instead of an ID", "Forms/Button/Secondary", "forms-button--secondary"],
  ["one word of it", "card", "forms-card--with-image"]
])("puts the name that was meant first after %s", (_name, typed, meant) => {
  expect(findClosestNames(typed, stories)[0]).toBe(meant)
})

it("finds nothing when no name comes close", () => {
  expect(findClosestNames("tooltip", stories)).toEqual([])
  expect(findClosestNames("", stories)).toEqual([])
  expect(findClosestNames("button", [])).toEqual([])
})
