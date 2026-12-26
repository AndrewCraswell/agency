import { expect, it } from "vite-plus/test"
import { hasMostlyNewCode } from "./newCode.ts"

const filesOf = (sizes: Record<string, number>, content = 1) =>
  new Map(Object.entries(sizes).map(([file, bytes]) => [file, new Uint8Array(bytes).fill(content)]))

const last = filesOf({ "main.a1.js": 900, "menu.b2.js": 100, "photo.png": 5000 })

it.each([
  ["one large file has a new name", filesOf({ "main.c3.js": 900, "menu.b2.js": 100, "photo.png": 5000 }), true],
  ["a file has other content under the same name", filesOf({ "main.a1.js": 900 }, 2), true],
  ["only a small file is new", filesOf({ "main.a1.js": 900, "menu.d4.js": 100 }), false],
  ["only a picture is new", filesOf({ "main.a1.js": 900, "other.png": 9000 }), false]
])("knows whether most of the code is new when %s", (_name, files, isNew) => {
  expect(hasMostlyNewCode(files, last)).toBe(isNew)
})
