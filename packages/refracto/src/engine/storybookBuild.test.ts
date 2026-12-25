import { writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vite-plus/test"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { checkBuilder, readStories } from "./storybookBuild.ts"

async function createBuild<Value>(files: Record<string, Value>): Promise<string> {
  const directory = await createTemporaryFolder()
  await Promise.all(
    Object.entries(files).map(([name, content]) => writeFile(path.join(directory, name), JSON.stringify(content)))
  )

  return directory
}

it("lists stories, without docs pages and stories tagged !test", async () => {
  const entry = { type: "story", title: "Button", name: "Primary", tags: ["dev", "test"] }

  const directory = await createBuild({
    "index.json": {
      v: 5,
      entries: {
        "button--primary": { ...entry, id: "button--primary" },
        "button--draft": { ...entry, id: "button--draft", tags: ["dev"] },
        "button--docs": { ...entry, id: "button--docs", type: "docs" },
        "card--plain": {
          ...entry,
          id: "card--plain",
          title: "Card",
          name: "Plain",
          importPath: "./src/Card.stories.tsx",
          tags: ["test", "play-fn"]
        }
      }
    }
  })

  expect(await readStories(directory)).toEqual([
    { id: "button--primary", title: "Button", name: "Primary", file: null, hasTest: false },
    { id: "card--plain", title: "Card", name: "Plain", file: "src/Card.stories.tsx", hasTest: true }
  ])
})

it("explains that a folder isn't a finished Storybook", async () => {
  await expect(readStories(await createTemporaryFolder())).rejects.toThrow("doesn't contain a finished Storybook")
})

it("rejects a Storybook made by another builder", async () => {
  const vite = await createBuild({ "project.json": { builder: "@storybook/builder-vite" } })

  const vitePath = await createBuild({
    "project.json": { builder: "C:\\shop\\node_modules\\@storybook\\builder-vite\\dist\\index.js" }
  })

  const webpack = await createBuild({ "project.json": { builder: "@storybook/builder-webpack5" } })

  await expect(checkBuilder(vite, ["@storybook/builder-vite"])).resolves.toBeUndefined()
  await expect(checkBuilder(vitePath, ["@storybook/builder-vite"])).resolves.toBeUndefined()
  await expect(checkBuilder(webpack, ["@storybook/builder-vite"])).rejects.toThrow("@storybook/builder-webpack5")
})
