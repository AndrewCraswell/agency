import { expect, it } from "vite-plus/test"
import { pathPattern, TooMuchWorkError } from "./pathPattern.ts"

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
  ["src/**/!(butter|field)*.stories.+(js|tsx)", ["src/button.stories.tsx", "src/button.dev.stories.tsx"]],
  ["src/!(form)/*.stories.js", ["src/.cache/field.stories.js"]],
  ["lib/!(legacy)/*.story.tsx", ["lib/next/menu.story.tsx"]],
  ["{src/forms,lib/{next,old}}/*.*.*", ["src/forms/field.stories.js", "lib/next/menu.story.tsx"]],
  ["src/*/*.stories.js", ["src/forms/field.stories.js"]],
  ["src/.cache/*.stories.js", ["src/.cache/field.stories.js"]],
  ["src/butto?.test.tsx", ["src/button.test.tsx"]],
  [
    "+(src|lib)/+(for|ms|next)/*.+(stories|story).+(js|ts|x)",
    ["src/forms/field.stories.js", "lib/next/menu.story.tsx"]
  ],
  ["src/+(for)/*.stories.js", []],
  ["{src/**/f,lib/next/m}*.@(js|story.tsx)", ["src/forms/field.stories.js", "lib/next/menu.story.tsx"]]
])("finds the files for %s", (pattern, files) => {
  const matcher = pathPattern(pattern)

  expect(PATHS.filter((path) => matcher?.(path, { stepsLeft: 10_000 }))).toEqual(files)
})

it.each([
  "src/[ab].stories.tsx",
  "src/*(a|b).stories.tsx",
  "src/+(a*|b).stories.tsx",
  "src/+(a|).stories.tsx",
  "src/@(a/|b)*.stories.tsx",
  "src/@(a|b.stories.tsx",
  "src/!(*.dev).stories.tsx",
  "src/!(a)",
  "src/**",
  "src/**@(a|b).stories.tsx",
  "src/!(a)?*.stories.tsx",
  "src/@(a?|b).stories.tsx",
  "src/!({a,b})*.stories.tsx",
  "src/+({a,b}).stories.tsx",
  "src/{,a}*.stories.tsx",
  "src/{*,a}.stories.tsx",
  "src/{a/,b}*.stories.tsx",
  "src/a{**,b}.stories.tsx",
  "src/**{a,b}.stories.tsx",
  "src/*{*/a,b}.stories.tsx",
  "src/{a}.stories.tsx",
  "src/{a,b.stories.tsx",
  "{../src,../lib}/*.stories.tsx"
])("can't read %s", (pattern) => {
  expect(pathPattern(pattern)).toBeNull()
})

it("never takes much longer for a pattern that a regular expression would get lost in", () => {
  const name = "a".repeat(200)
  const work = { stepsLeft: 200_000 }

  expect(pathPattern(`${"*a".repeat(50)}*b`)?.(name, work)).toBe(false)
  expect(pathPattern(`${"**/".repeat(50)}b`)?.("a/".repeat(100), work)).toBe(false)
  expect(pathPattern(`${"!(b)".repeat(50)}c`)?.(name, work)).toBe(false)
  expect(pathPattern("{a,b}".repeat(50))).toBeNull()
  expect(pathPattern(`${"+(a|aa)".repeat(50)}c`)?.(name, work)).toBe(false)
  expect(work.stepsLeft).toBeGreaterThan(0)
})

it("stops when it runs out of steps, and doesn’t read a pattern longer than any path", () => {
  expect(() => pathPattern("*a*a*b")?.("a".repeat(100), { stepsLeft: 100 })).toThrow(TooMuchWorkError)
  expect(pathPattern("a".repeat(2000))).toBeNull()
})

it("reads the longest patterns and paths", () => {
  const work = { stepsLeft: 10_000_000 }

  expect(pathPattern("**/".repeat(330))?.("a/".repeat(2000), work)).toBe(true)
  expect(pathPattern(`${"*".repeat(999)}a`)?.("a".repeat(4000), work)).toBe(true)
  expect(pathPattern("+(a|b)c")?.(`${"ab".repeat(2000)}c`, work)).toBe(true)
  expect(pathPattern(`${"?".repeat(999)}a`)?.("a".repeat(4000), work)).toBe(false)
  expect(pathPattern(`${"@(".repeat(333)}a${")".repeat(333)}`)?.("a", work)).toBe(true)
  expect(pathPattern(`${"{".repeat(499)}a${"}".repeat(499)}`)).toBeNull()
})
