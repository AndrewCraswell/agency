import path from "node:path"
import { z } from "zod"
import type { RepositoryFiles } from "../contracts/repositoryList.ts"
import { isTemplate } from "./isTemplate.ts"
import { pathPattern, TooMuchWorkError, type Work } from "./pathPattern.ts"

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

/** The end of a pattern that only finds those files, or pages of documentation. Anything else needs an addon to read it. */
const USUAL_NAME = /stor(?:y|ies)|mdx/

/** What Storybook looks for in a folder that the settings name without a pattern. */
const FILES_IN_FOLDER = "**/*.stories.@(js|jsx|mjs|ts|tsx)"

/**
 * In a broken file, a text or a comment may never end. This still takes it as one, so that the search doesn't start again
 * at every symbol of it. That would take minutes for a long file.
 */
const TEXT_OR_COMMENT =
  /(["'])(?:\\[\s\S]?|(?!\1)[^\\\n])*(\1|(?=\n)|$)|`(?:\\[\s\S]?|[^\\`])*(`|$)|\/\*[\s\S]*?(?:\*\/|$)|\/\/.*/g

/** The largest of 20 real projects needs about a third of them. All of them take about two seconds. */
const MOST_STEPS = 10_000_000

const packageSchema = z.object({ name: z.string() })

/** Finds every Storybook in a repository from its files, without running any of its code. Sorted by folder. */
export async function findStorybooks(files: RepositoryFiles, repositoryName: string): Promise<FoundStorybook[]> {
  const paths = await files.list()
  const storyFiles = paths.filter((file) => STORY_FILE.test(file))
  const settingsFiles = findSettings(paths)
  const work: Work = { stepsLeft: MOST_STEPS }

  const texts = await files.read(
    settingsFiles.flatMap(({ folder, file }) => [file, path.posix.join(folder, "package.json")])
  )

  // Most repositories have none of these, and a large one has too many files to look at them again for each folder.
  const packageTemplates = paths.filter((file) => path.posix.basename(file).startsWith("package.json."))

  const listTemplateFiles = (folder: string) =>
    packageTemplates
      .filter((file) => path.posix.dirname(file) === (folder || "."))
      .map((file) => path.posix.basename(file))

  return settingsFiles.flatMap(({ folder, file }, index) => {
    const patterns = readStoryPatterns(texts[index * 2] ?? "")
    const packageName = readPackageName(texts[index * 2 + 1] ?? null)

    // Other Storybooks in the repository build on settings without any stories.
    if (patterns?.length === 0 || isTemplate(packageName, listTemplateFiles(folder))) {
      return []
    }

    return [
      {
        folder,
        name: nameStorybook(folder, repositoryName, packageName),
        storyFiles: patterns && countMatches(storyFiles, patterns, path.posix.dirname(file), work)
      }
    ]
  })
}

/** Returns null when Refracto can't read one of the patterns, or when they need too much work. */
function countMatches(
  storyFiles: readonly string[],
  patterns: readonly string[],
  settingsFolder: string,
  work: Work
): number | null {
  const matchers = patterns.map((pattern) => pathPattern(path.posix.join(settingsFolder, pattern)))

  if (matchers.includes(null)) {
    return null
  }

  try {
    return storyFiles.filter((file) => matchers.some((matcher) => matcher?.(file, work))).length
  } catch (error) {
    if (error instanceof TooMuchWorkError) {
      return null
    }

    throw error
  }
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
  let isBroken = false

  // With a number in place of each text, a bracket or a `//` in a pattern can't be mistaken for code.
  const code = settings.replaceAll(TEXT_OR_COMMENT, (match: string, _, end?: string, templateEnd?: string) => {
    if (match.startsWith("/")) {
      return " "
    }

    isBroken ||= !(end || templateEnd)

    return `"${texts.push(match.slice(1, -1)) - 1}"`
  })

  const found = /\bstories\s*:\s*\[((?:"\d+"|\w+\s*:|[\s,{}])*)\]/.exec(code)

  // Elsewhere, code could add to the list. A mention inside a regular expression can't, such as `/\.stories\.tsx$/`.
  const mentions = code.match(/\bstories\b(?![\\/])/g)?.length

  if (isBroken || !found || mentions !== 1 || /(?:\b|_)indexers\b/.test(code) || !isFinal(code, found)) {
    return null
  }

  const textAt = (index: string | undefined) => (index === undefined ? undefined : texts[Number(index)])

  const patterns = [...found[1]!.matchAll(/\{([^{}]*)\}|"(\d+)"/g)].flatMap(([, entry, index]) => {
    if (entry === undefined) {
      const pattern = textAt(index)!

      // A path without a pattern is a folder.
      return [pattern, `${pattern}/${FILES_IN_FOLDER}`]
    }

    const directory = textAt(/\bdirectory\s*:\s*"(\d+)"/.exec(entry)?.[1])
    const fileNames = textAt(/\bfiles\s*:\s*"(\d+)"/.exec(entry)?.[1]) ?? FILES_IN_FOLDER

    return directory === undefined ? [] : [`${directory}/${fileNames}`]
  })

  return patterns.some((pattern) => pattern.includes("${") || hasUnusualNames(pattern)) ? null : patterns
}

/** Whether a pattern can find files that Storybook only reads with an addon, such as `*.tsx`. */
function hasUnusualNames(pattern: string): boolean {
  const name = path.posix.basename(pattern)

  // Without these symbols, it's a folder.
  return /[*?.({]/.test(name.replace(/^\.+$/, "")) && !USUAL_NAME.test(name)
}

/**
 * Says whether the settings are what the object with the list says. Something behind the list can replace it, such as
 * `...shared`, and so can a function that gets the object.
 */
function isFinal(code: string, list: RegExpExecArray): boolean {
  const before = walkOut(code, list.index - 1, -1)
  const after = walkOut(code, list.index + list[0].length, 1)

  if (!before || !after || after.content.includes("...")) {
    return false
  }

  // Only a type can follow the list, and not `.concat(others)`.
  if (!/^\s*(?:(?:as|satisfies)\b[^,]*)?(?:,|$)/.test(after.content)) {
    return false
  }

  // A long file could keep a search in all of it busy.
  const start = code.slice(Math.max(before.edge - 200, 0), before.edge)
  const name = /\b(?:const|let|var)\s+(\w+)\s*(?::[^=]*)?=[\s(]*$/.exec(start)?.[1]

  if (name === undefined) {
    return /(?:\bexport\s+default|\bmodule\.exports\s*=|\bdefineMain\s*\()[\s(]*$/.test(start)
  }

  // Other functions can have a variable with the same name, so only what happens to the object itself counts.
  const isExported = new RegExp(String.raw`\b(?:export\s+default|module\.exports\s*=)\s+${name}\b(?!\s*[.([])`).test(
    code
  )

  return isExported && !new RegExp(String.raw`\bassign\s*\(\s*${name}\b`).test(code)
}

/** Goes from a place in an object to its start or its end. Returns what is directly in the object on the way there. */
function walkOut(code: string, place: number, step: -1 | 1): { edge: number; content: string } | null {
  const [inwards, outwards] = step === 1 ? ["([{", ")]}"] : [")]}", "([{"]
  let content = ""
  let depth = 0

  for (let index = place; index >= 0 && index < code.length; index += step) {
    const symbol = code.charAt(index)

    if (inwards.includes(symbol)) {
      depth += 1
    } else if (outwards.includes(symbol)) {
      depth -= 1
    } else if (depth === 0) {
      content += symbol
    }

    if (depth < 0) {
      return { edge: index, content }
    }
  }

  return null
}

function nameStorybook(folder: string, repositoryName: string, packageName: string | null): string {
  const name = folder ? (packageName ?? path.posix.basename(folder)) : repositoryName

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
