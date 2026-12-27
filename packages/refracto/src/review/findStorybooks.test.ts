import { expect, it } from "vite-plus/test"
import { findStorybooks } from "./findStorybooks.ts"

/** Finds the Storybooks in a repository called `shop` that has these files. */
function findIn(files: Record<string, string>) {
  return findStorybooks(
    {
      list: async () => Object.keys(files),
      read: async (paths) => paths.map((path) => files[path] ?? null)
    },
    "shop"
  )
}

it("finds each Storybook with its name, folder, and number of story files", async () => {
  const found = await findIn({
    ".storybook/main.ts": `export default { stories: ["../src/**/*.stories.tsx"] }`,
    "package.json": `{ "name": "contoso-monorepo" }`,
    "src/cart.stories.tsx": "",
    "packages/ui/.storybook/main.js": `module.exports = { stories: ['../src/**/*.stories.@(js|tsx)', '../docs/*.mdx'] }`,
    "packages/ui/package.json": `{ "name": "@contoso/ui-kit" }`,
    "packages/ui/docs/start.mdx": "",
    "packages/ui/src/button.stories.tsx": "",
    "packages/ui/src/forms/field.stories.js": "",
    "packages/ui/src/button.tsx": "",
    "apps/email/.storybook/main.mjs": `export default { stories: ["../*.stories.tsx"] }`
  })

  expect(found).toEqual([
    { folder: "", name: "Shop", storyFiles: 1 },
    { folder: "apps/email", name: "Email", storyFiles: 0 },
    { folder: "packages/ui", name: "Ui kit", storyFiles: 2 }
  ])
})

it("finds settings in folders with other common names, and one Storybook for each folder", async () => {
  const found = await findIn({
    "storybook/main.ts": `export default { stories: ["../src/*.story.tsx"] }`,
    "src/menu.story.tsx": "",
    "packages/web/.storybook-next/main.ts": `export default { stories: [] }`,
    "packages/web/.storybook/main.ts": `export default { stories: ["../*.stories.ts"] }`,
    "packages/web/menu.stories.ts": "",
    "packages/storybook-settings/main.ts": "",
    "src/main.ts": ""
  })

  expect(found).toEqual([
    { folder: "", name: "Shop", storyFiles: 1 },
    { folder: "packages/web", name: "Web", storyFiles: 1 }
  ])
})

it("counts the story files in folders that the settings name", async () => {
  const [storybook] = await findIn({
    ".storybook/main.ts": `export default {
      stories: [
        "../pages", // Without a pattern
        { directory: "../src", titlePrefix: "Source" },
        { directory: "../old", files: "*.story.*" },
      ],
    }`,
    "pages/home.stories.tsx": "",
    "src/forms/field.stories.ts": "",
    "old/menu.story.js": "",
    "old/menu.stories.js": ""
  })

  expect(storybook?.storyFiles).toBe(3)
})

it.each([
  ["a list from another file", `import { files } from "./files"; export default { stories: files }`],
  [
    "other files for a release",
    `export default { stories: isRelease ? ["../a/*.stories.ts"] : ["../*/*.stories.ts"] }`
  ],
  ["a list with more in it", `export default { stories: ["../a/*.stories.ts", ...others] }`],
  ["a list that grows later", `const main = { stories: ["../a/*.stories.ts"] }; main.stories.push(more())`],
  ["a path with a variable", "export default { stories: [`../${folder}/*.stories.ts`] }"],
  ["a pattern with rare symbols", `export default { stories: ["../[ab]/*.stories.ts"] }`],
  ["settings from a package", `export { default } from "@contoso/storybook-settings"`]
])("gives no number for %s, because it could be wrong", async (_, settings) => {
  const found = await findIn({ ".storybook/main.ts": settings, "a/one.stories.ts": "", "b/two.stories.ts": "" })

  expect(found).toEqual([{ folder: "", name: "Shop", storyFiles: null }])
})

it("ignores comments, and code that only recognizes story files", async () => {
  const found = await findIn({
    ".storybook/main.ts": `
      // stories: ["../old/*.stories.ts"]
      /* The stories are in one folder. */
      export default { stories: ["../a/*.stories.ts"], test: /\\.stories\\.ts$/ }`,
    "a/one.stories.ts": "",
    "old/two.stories.ts": ""
  })

  expect(found[0]?.storyFiles).toBe(1)
})

it("leaves out settings that other Storybooks build on", async () => {
  const found = await findIn({
    ".storybook/main.js": "module.exports = { stories: [], addons: [] }",
    "apps/shop/.storybook/main.js": `module.exports = { ...shared, stories: ["../*.stories.js"] }`,
    "apps/shop/package.json": "not JSON"
  })

  expect(found).toEqual([{ folder: "apps/shop", name: "Shop", storyFiles: 0 }])
})

it("finds nothing in a repository without a Storybook", async () => {
  expect(await findIn({ "src/index.ts": "", "docs/storybook.md": "" })).toEqual([])
})
