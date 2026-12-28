import { readFile, realpath } from "node:fs/promises"
import path from "node:path"
import { isMissing, writeFileSafely } from "@better-apps/refracto/adapters/files"
import { compareImages, type ImageDifference } from "@better-apps/refracto/engine/imageComparison"
import { readPng } from "@better-apps/refracto/engine/pngFiles"
import { colors } from "./colors.ts"
import { measureDifference } from "./measureDifference.ts"
import { describeComparison, print, printJson } from "./output.ts"

export interface DiffFlags {
  json?: boolean
  output?: string
}

/** Compares two pictures the way every run does, and saves what differs. Returns the exit code. */
export async function diff(before: string, after: string, { json = false, output }: DiffFlags): Promise<number> {
  const file = output ?? nameDifference(after)

  const [beforePng, afterPng] = await Promise.all([readPicture(before), readPicture(after)])

  if (await isOneOf(file, [before, after])) {
    throw new Error(`The difference can't replace ${file}, because that is one of the pictures to compare.`)
  }

  const result = comparePictures([before, beforePng], [after, afterPng])

  if (result.status === "different") {
    await saveDifference(file, result.diffPng)
  }

  const difference = result.status === "different" ? toPortablePath(file) : null

  if (json) {
    printJson({ status: result.status, ...measureDifference(result), difference })
  } else {
    print(describeResult(result, difference))
  }

  return result.status === "same" ? 0 : 1
}

/** Puts it next to the newer picture, so that comparing several pairs at once doesn't mix them up. */
function nameDifference(after: string): string {
  const { dir, name } = path.parse(after)

  return path.join(dir, `${name}.difference.png`)
}

/** Whether a path leads to one of these files, also through a linked folder or with other capitals in its name. */
async function isOneOf(file: string, others: readonly string[]): Promise<boolean> {
  // A file that isn't there yet can't be one of them.
  const [target, ...places] = await Promise.all([file, ...others].map((name) => realpath(name).catch(() => null)))

  return target !== null && places.includes(target)
}

async function readPicture(file: string): Promise<Uint8Array> {
  const bytes = await readBytes(file)

  // Every PNG file says so right after its first byte.
  if (bytes.toString("latin1", 1, 4) !== "PNG") {
    throw new Error(`${file} isn't a PNG file. Refracto can only compare those.`)
  }

  return bytes
}

async function readBytes(file: string): Promise<Buffer> {
  try {
    return await readFile(file)
  } catch (error) {
    throw new Error(describeReadError(file, error), { cause: error })
  }
}

function describeReadError<Input>(file: string, error: Input): string {
  if (isMissing(error)) {
    return `There is no file ${file}.`
  }

  const isFolder = error instanceof Error && "code" in error && error.code === "EISDIR"

  return isFolder ? `${file} is a folder, not a picture.` : `${file} can't be read: ${messageOf(error)}`
}

type NamedPicture = readonly [file: string, png: Uint8Array]

function comparePictures(before: NamedPicture, after: NamedPicture): ImageDifference {
  try {
    return compareImages(before[1], after[1])
  } catch (error) {
    // The comparison doesn't say which of the two it couldn't read.
    for (const [file, png] of [before, after]) {
      checkPicture(file, png)
    }

    throw error
  }
}

function checkPicture(file: string, png: Uint8Array): void {
  try {
    readPng(png)
  } catch (error) {
    throw new Error(`${file} is damaged: ${messageOf(error)}`, { cause: error })
  }
}

async function saveDifference(file: string, png: Uint8Array): Promise<void> {
  try {
    await writeFileSafely(file, png)
  } catch (error) {
    throw new Error(`The difference can't be saved as ${file}: ${messageOf(error)}`, { cause: error })
  }
}

/** Every system can open a path with forward slashes, and a script can compare it. */
function toPortablePath(file: string): string {
  return file.replaceAll(path.sep, path.posix.sep)
}

function describeResult(result: ImageDifference, difference: string | null): string {
  return difference === null
    ? colors.green("Same: no difference that anyone could see.")
    : `${colors.yellow("Different:")} ${describeComparison(result)}.\n${colors.dim(`Difference: ${difference}`)}`
}

function messageOf<Input>(error: Input): string {
  return error instanceof Error ? error.message : String(error)
}
