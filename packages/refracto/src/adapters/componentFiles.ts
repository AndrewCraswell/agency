import type { BaselineChange, BaselineManifest, CaptureEnvironment } from "../contracts/baselines.ts"
import { hashBytes } from "../hash.ts"
import { findComponentId } from "../review/findComponentId.ts"
import { changeManifest, formatManifest, parseManifest } from "./manifests.ts"

/** Windows only opens paths of up to 260 characters, and the folders above the file need most of them. */
const MOST_CHARACTERS = 64
const SHORT_NAME = 40
const SHORT_HASH = 10

/** Windows doesn't allow these names, whatever the ending is. */
const RESERVED = /^(?:aux|con|nul|prn|com\d|lpt\d)$/

/** A file of baselines, as it was and as it has to be. `null` means that there is no file. */
export interface ChangedFile {
  name: string
  before: string | null
  after: string | null
}

/**
 * Names the file that has a component's baselines in every mode, such as `forms-button.json`. Names that a system could
 * refuse or confuse with another one, such as those with capital letters, get a hash.
 */
export function nameComponentFile(key: string): string {
  // A key starts with the story's ID.
  const component = findComponentId(key.split("/")[0]!)

  if (/^[a-z0-9_-]+$/.test(component) && component.length <= MOST_CHARACTERS && !RESERVED.test(component)) {
    return `${component}.json`
  }

  const readable = component
    .normalize("NFC")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}_-]+/gu, "-")

  return `${Array.from(readable).slice(0, SHORT_NAME).join("")}.${hashBytes(component).slice(0, SHORT_HASH)}.json`
}

export const nameComponentFiles = (keys: readonly string[]): string[] => [...new Set(keys.map(nameComponentFile))]

/**
 * Applies every change to the files of its component, or none. `read` gets the content of files in the order of their
 * names. A file that has nothing left has to go.
 */
export async function changeComponentFiles(
  environment: CaptureEnvironment,
  changes: readonly BaselineChange[],
  read: (names: readonly string[]) => Promise<readonly (string | null)[]>
): Promise<ChangedFile[]> {
  const byName = Map.groupBy(changes, ({ key }) => nameComponentFile(key))
  const texts = await read([...byName.keys()])

  return Array.from(byName, ([name, own], index) => {
    const before = texts[index] ?? null
    const manifest = changeManifest(before === null ? null : parseManifest(before, name), environment, own)

    return { name, before, after: Object.keys(manifest.entries).length > 0 ? formatManifest(manifest) : null }
  })
}

/** Puts the files of one environment together. Returns null if there are none. */
export function joinManifests(manifests: readonly BaselineManifest[]): BaselineManifest | null {
  const [first] = manifests

  return first
    ? {
        environment: first.environment,
        createdAt: manifests.reduce(
          (oldest, { createdAt }) => (createdAt < oldest ? createdAt : oldest),
          first.createdAt
        ),
        entries: Object.assign({}, ...manifests.map(({ entries }) => entries))
      }
    : null
}
