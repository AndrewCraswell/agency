import { isString } from "es-toolkit"

/** A file of a Storybook, by its place in the list of files. One that isn't on the list keeps its name. */
export type FileReference = number | string

/** Shortens names of files. A story asks for hundreds, and both sides of a farm know the list. */
export function createFileNames(files: Iterable<string>) {
  const names = [...files]
  const places = new Map(names.map((name, place) => [name, place]))

  return {
    shorten: (list: readonly string[]): FileReference[] => list.map((name) => places.get(name) ?? name),
    restore: (list: readonly FileReference[]): string[] =>
      list.map((reference) => (isString(reference) ? reference : names[reference]!))
  }
}
