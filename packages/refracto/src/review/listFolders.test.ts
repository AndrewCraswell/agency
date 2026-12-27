import { expect, it } from "vite-plus/test"
import { listFolders } from "./listFolders.ts"

const FILES = [
  "README.md",
  "packages/ui/.storybook/main.ts",
  "packages/ui/package.json",
  "packages/tokens/package.json",
  "packages/ui-kit/package.json",
  "apps/shop/src/index.ts"
]

it("lists the folders at the top of a repository by name, without its files", () => {
  expect(listFolders(FILES, ["packages/ui"], "")).toEqual([
    { path: "apps", name: "apps", hasFolders: true, hasStorybook: false },
    { path: "packages", name: "packages", hasFolders: true, hasStorybook: false }
  ])
})

it("marks a folder with a Storybook, and says which ones have more folders", () => {
  expect(listFolders(FILES, ["packages/ui"], "packages")).toEqual([
    { path: "packages/tokens", name: "tokens", hasFolders: false, hasStorybook: false },
    { path: "packages/ui", name: "ui", hasFolders: true, hasStorybook: true },
    { path: "packages/ui-kit", name: "ui-kit", hasFolders: false, hasStorybook: false }
  ])
})

it("doesn’t take a folder for the start of another one’s name", () => {
  expect(listFolders(FILES, [], "packages/ui").map(({ name }) => name)).toEqual([".storybook"])
})
