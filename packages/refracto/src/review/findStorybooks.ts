import path from "node:path"
import { z } from "zod"
import type { RepositoryFiles } from "../contracts/repositoryList.ts"
import { pathPattern } from "./pathPattern.ts"

export interface FoundStorybook {
  /** The folder that the settings folder is in, such as `packages/ui`. Empty for the top of the repository. */
  folder: string
  /** A name to start with. */
  name: string
  /** Null when only a build can tell, because code puts the settings together. */
  storyFiles: number | null
}

/** Most use `.storybook`. Some have `storybook`, or one for each version, such as `.storybook-v12`. */
const SETTINGS_FILE = /^(?:(.*)\/)?(?:\.?storybook|\.storybook[-_.][^/]+)\/main\.[cm]?[jt]sx?$/

/** The files that Storybook takes stories from. */
const STORY_FILE = /(?:stories|story)\.(?:(?:m?js|ts)x?|svelte|vue)$/

/** What Storybook looks for in a folder that the settings name without a pattern. */
const FILES_IN_FOLDER = "**/*.stories.@(js|jsx|mjs|ts|tsx)"

const TEXT_OR_COMMENT = /(["'])(?:\\.|(?!\1)[^\\\n])*\1|`(?:\\.|[^\\`])*`|\/\*[\s\S]*?\*\/|\/\/.*/g

const packageSchema = z.object({ name: z.string() })

/** Finds every Storybook in a repository from its files, without running any of its code. Sorted by folder. */
export async function findStorybooks(files: RepositoryFiles, repositoryName: string): Promise<FoundStorybook[]> {
  const paths = await files.list()
  const storyFiles = paths.filter((file) => STORY_FILE.test(file))
  const settingsFiles = findSettings(paths)

  const texts = await files.read(
    settingsFiles.flatMap(({ folder, file }) => [file, path.posix.join(folder, "package.json")])
  )

  return settingsFiles.flatMap(({ folder, file }, index) => {
    const patterns = readStoryPatterns(texts[index * 2] ?? "")

    // Other Storybooks in the repository build on settings without any stories.
    if (patterns?.length === 0) {
      return []
    }

    return [
      {
        folder,
        name: nameStorybook(folder, repositoryName, texts[index * 2 + 1] ?? null),
        storyFiles: patterns && countMatches(storyFiles, patterns, path.posix.dirname(file))
      }
    ]
  })
}

/** Returns null when Refracto can't read one of the patterns. */
function countMatches(
  storyFiles: readonly string[],
  patterns: readonly string[],
  settingsFolder: string
): number | null {
  const matchers = patterns.map((pattern) => pathPattern(path.posix.join(settingsFolder, pattern)))

  return matchers.includes(null)
    ? null
    : storyFiles.filter((file) => matchers.some((matcher) => matcher?.test(file))).length
}

/** Returns one settings file for each folder, because a folder is one project even when it has several of them. Prefers `.storybook`. */
function findSettings(paths: readonly string[]): { folder: string; file: string }[] {
  const files = new Map<string, string>()

  for (const file of paths) {
    const settings = SETTINGS_FILE.exec(file)
    const folder = settings?.[1] ?? ""
    const isUsual = path.posix.basename(path.posix.dirname(file)) === ".storybook"

    if (settings && (isUsual || !files.has(folder))) {
      files.set(folder, file)
    }
  }

  return [...files]
    .map(([folder, file]) => ({ folder, file }))
    .toSorted((left, right) => compare(left.folder, right.folder))
}

function compare(left: string, right: string): number {
  return left < right ? -1 : Number(left > right)
}

/** Returns the patterns for story files, or null unless the settings spell out every one of them. */
function readStoryPatterns(settings: string): string[] | null {
  const texts: string[] = []

  // With a number in place of each text, a bracket or a `//` in a pattern can't be mistaken for code.
  const code = settings.replaceAll(TEXT_OR_COMMENT, (match) =>
    match.startsWith("/") ? " " : `"${texts.push(match.slice(1, -1)) - 1}"`
  )

  const list = /\bstories\s*:\s*\[((?:"\d+"|\w+\s*:|[\s,{}])*)\]/.exec(code)?.[1]

  // Elsewhere, code could add to the list. A mention inside a regular expression can't, such as `/\.stories\.tsx$/`.
  const mentions = code.match(/\bstories\b(?![\\/])/g)?.length

  if (list === undefined || mentions !== 1) {
    return null
  }

  const textAt = (index: string | undefined) => (index === undefined ? undefined : texts[Number(index)])

  const patterns = [...list.matchAll(/\{([^{}]*)\}|"(\d+)"/g)].flatMap(([, entry, index]) => {
    if (entry === undefined) {
      const pattern = textAt(index)!

      // A path without a pattern is a folder.
      return [pattern, `${pattern}/${FILES_IN_FOLDER}`]
    }

    const directory = textAt(/\bdirectory\s*:\s*"(\d+)"/.exec(entry)?.[1])
    const fileNames = textAt(/\bfiles\s*:\s*"(\d+)"/.exec(entry)?.[1]) ?? FILES_IN_FOLDER

    return directory === undefined ? [] : [`${directory}/${fileNames}`]
  })

  return patterns.some((pattern) => pattern.includes("${")) ? null : patterns
}

function nameStorybook(folder: string, repositoryName: string, packageJson: string | null): string {
  const name = folder ? (readPackageName(packageJson) ?? path.posix.basename(folder)) : repositoryName

  const words = name
    .replace(/^@[^/]+\//, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(" ")

  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`
}

function readPackageName(packageJson: string | null): string | null {
  try {
    return packageSchema.parse(JSON.parse(packageJson ?? "")).name
  } catch {
    return null
  }
}
