import { expect, it } from "vite-plus/test"
import { createFileNames } from "./fileNames.ts"

it("restores every name, even one that isn't on the list", () => {
  const { restore, shorten } = createFileNames(["iframe.html", "assets/button.js"])
  const short = shorten(["assets/button.js", "missing.png"])

  expect(short).toEqual([1, "missing.png"])
  expect(restore(short)).toEqual(["assets/button.js", "missing.png"])
})
