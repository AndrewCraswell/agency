import { expect, it } from "vite-plus/test"
import { joinNames } from "./names.ts"

it("lists names the way people say them", () => {
  expect(joinNames([])).toBe("")
  expect(joinNames(["Button"])).toBe("Button")
  expect(joinNames(["Button", "Card"])).toBe("Button and Card")
  expect(joinNames(["Button", "Card", "Dialog"])).toBe("Button, Card and Dialog")
  expect(joinNames(["Button", "Card", "Dialog", "Menu", "Tabs"])).toBe("Button, Card and 3 others")
  expect(joinNames(["Button", "Card", "Dialog"], { most: 1, rest: "more" })).toBe("Button and 2 more")
})
