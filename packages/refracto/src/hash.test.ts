import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { createTemporaryFolder } from "./fixtures/temporaryFolder.ts"
import { hashCode } from "./hash.ts"

async function writeCode(files: Record<string, string>): Promise<string> {
  const folder = await createTemporaryFolder()

  for (const [file, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(folder, file)), { recursive: true })
    await writeFile(path.join(folder, file), content)
  }

  return folder
}

it.each<[string, string, { alone: boolean; withSubfolders: boolean }]>([
  ["a file in the folder", "read.ts", { alone: true, withSubfolders: true }],
  ["a file in a subfolder", "webpack/read.ts", { alone: false, withSubfolders: true }],
  ["a test", "webpack/read.test.ts", { alone: false, withSubfolders: false }]
])("notices a change to %s only where it counts", async (_name, changed, expected) => {
  const files = { "read.ts": "1", "webpack/read.ts": "1", "webpack/read.test.ts": "1" }
  const before = await writeCode(files)
  const after = await writeCode({ ...files, [changed]: "2" })

  expect({
    alone: (await hashCode(before)) !== (await hashCode(after)),
    withSubfolders:
      (await hashCode(before, { withSubfolders: true })) !== (await hashCode(after, { withSubfolders: true }))
  }).toEqual(expected)
})
