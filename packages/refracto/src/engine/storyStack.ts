import { escapeRegExp } from "es-toolkit"

export interface StackPlace {
  /** The name of the function, or an empty text. */
  name: string
  /** The path of a file in the finished Storybook. */
  file: string
  line: number
  column: number
}

export interface StoryCode {
  /** The play function as it is in the finished Storybook. */
  playFunction: string
  storyId: string
  /** Reads a file of the finished Storybook as text. */
  readBuiltFile(this: void, file: string): Promise<string | null>
  /** The content of the file that defines the story, or null when it's unknown. */
  source: string | null
}

/** Reads the places in an error's stack. Leaves out scripts that aren't a file, such as Refracto's own. */
export function readStack(stack: string): StackPlace[] {
  return stack.split("\n").flatMap((line) => {
    const place = /^\s*at (?:(?<name>.+?) \()?(?<url>https?:\/\/\S+?):(?<line>\d+):(?<column>\d+)\)?$/.exec(
      line
    )?.groups

    return place?.url
      ? [
          {
            name: place.name ?? "",
            file: decodeURI(new URL(place.url).pathname).slice(1),
            line: Number(place.line),
            column: Number(place.column)
          }
        ]
      : []
  })
}

/**
 * Leaves out the file that runs every test, because nobody can fix a test there. `runPhase` starts the play function, and
 * `track` wraps what it calls.
 */
export function leaveOutStorybook(places: readonly StackPlace[]): readonly StackPlace[] {
  const runner =
    places.find(({ name }) => /\brunPhase$/.test(name)) ?? places.find(({ name }) => name.endsWith(".track"))

  const own = places.filter(({ file }) => file !== runner?.file)

  return own.length > 0 ? own : places
}

/**
 * Finds the line of the story's file for a place inside its play function, or returns null. A finished Storybook usually
 * has no source maps, and its code is one long line. It still calls the same methods in the same order, so the third
 * `.toBe(` there is also the third one in the story's file.
 */
export async function findSourceLine(place: StackPlace, story: StoryCode): Promise<number | null> {
  const { playFunction, readBuiltFile, source, storyId } = story
  const built = source && playFunction && (await readBuiltFile(place.file))

  if (!built) {
    return null
  }

  const offset = offsetOf(built, place)
  const start = built.lastIndexOf(playFunction, offset)
  const position = offset - start

  if (start === -1 || position >= playFunction.length) {
    return null
  }

  const sections = [findStorySection(source, storyId), { start: 0, text: source }]

  for (const { pattern, position: target } of listLandmarks(playFunction, position)) {
    const before = [...playFunction.matchAll(pattern)].map(({ index }) => index)
    const turn = before.indexOf(target)

    for (const section of sections) {
      const found = section ? [...section.text.matchAll(pattern)] : []

      if (section && turn !== -1 && found.length === before.length) {
        return source.slice(0, section.start + found[turn]!.index).split("\n").length
      }
    }
  }

  return null
}

/** What can be recognized at a position, however short a build has made the other names. */
function listLandmarks(code: string, position: number): { pattern: RegExp; position: number }[] {
  const call = /^(?:await\s*)?(?<owner>(?:[\w$]+\??\.)*)(?<name>[\w$]+)\s*\(\s*(?:(["'`])(?<text>[^"'`\\\n]+)\3)?/.exec(
    code.slice(position)
  )

  if (!call?.groups) {
    return []
  }

  const { name = "", owner = "", text } = call.groups
  const nameAt = position + call[0].indexOf(owner + name) + owner.length
  const isMethod = code[nameAt - 1] === "."

  const landmarks = [
    isMethod
      ? { pattern: new RegExp(String.raw`(?<=\.\s*)${escapeRegExp(name)}\b`, "g"), position: nameAt }
      : { pattern: new RegExp(String.raw`(?<![\w$.])${escapeRegExp(name)}\s*\(`, "g"), position: nameAt }
  ]

  if (text === undefined) {
    return landmarks
  }

  const label = {
    pattern: new RegExp(String.raw`(?<=["'\`])${escapeRegExp(text)}(?=["'\`])`, "g"),
    position: position + call[0].length - text.length - 1
  }

  // A plain function often has a new, short name in the build, so the text it is called with says more.
  return isMethod ? [...landmarks, label] : [label, ...landmarks]
}

/** Finds the story's own part of its file, because other stories there often make the same calls. */
function findStorySection(source: string, storyId: string): { start: number; text: string } | null {
  const simplify = (name: string) => name.toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, "")
  const wanted = simplify(storyId.slice(storyId.indexOf("--") + 2))
  const exports = [...source.matchAll(/^export (?:const|let|var|(?:async )?function) (?<name>[\w$]+)/gm)]
  const index = exports.findIndex(({ groups }) => simplify(groups?.name ?? "") === wanted)
  const start = exports[index]?.index

  return start === undefined ? null : { start, text: source.slice(start, exports[index + 1]?.index) }
}

function offsetOf(text: string, { line, column }: StackPlace): number {
  let start = 0

  for (let current = 1; current < line; current += 1) {
    start = text.indexOf("\n", start) + 1
  }

  return start + column - 1
}
