import { expect, it } from "vite-plus/test"
import { pathPattern } from "./pathPattern.ts"

const PATHS = [
  "button.stories.tsx",
  "src/button.stories.tsx",
  "src/button.dev.stories.tsx",
  "src/button.test.tsx",
  "src/forms/field.stories.js",
  "src/.cache/field.stories.js",
  "lib/legacy/menu.story.tsx",
  "lib/next/menu.story.tsx"
]

it.each([
  ["src/*.stories.tsx", ["src/button.stories.tsx", "src/button.dev.stories.tsx"]],
  [
    "**/*.stories.@(js|tsx)",
    ["button.stories.tsx", "src/button.stories.tsx", "src/button.dev.stories.tsx", "src/forms/field.stories.js"]
  ],
  ["src/**/*.stories.{js,jsx}", ["src/forms/field.stories.js"]],
  ["src/**/!(*.dev).stories.+(js|tsx)", ["src/button.stories.tsx", "src/forms/field.stories.js"]],
  ["lib/!(legacy)/*.story.tsx", ["lib/next/menu.story.tsx"]],
  ["{src/forms,lib/{next,old}}/*.*.*", ["src/forms/field.stories.js", "lib/next/menu.story.tsx"]],
  ["src/*/*.stories.js", ["src/forms/field.stories.js"]],
  ["src/.cache/*.stories.js", ["src/.cache/field.stories.js"]],
  ["src/butto?.test.tsx", ["src/button.test.tsx"]]
])("finds the files for %s", (pattern, files) => {
  const matcher = pathPattern(pattern)

  expect(PATHS.filter((path) => matcher?.test(path))).toEqual(files)
})

it.each(["src/[ab].stories.tsx", "src/*(a|b).stories.tsx", "src/@(a|b.stories.tsx"])("can't read %s", (pattern) => {
  expect(pathPattern(pattern)).toBeNull()
})
