import { sumBy } from "es-toolkit"

type Files = ReadonlyMap<string, Uint8Array>

/**
 * Whether most of a Storybook's code is not in the last one. Vite spreads an app over many small files, of which few change.
 * Webpack can put nearly all of it into one file, and then all of that is new after every edit.
 */
export function hasMostlyNewCode(files: Files, last: Files): boolean {
  const code = [...files].filter(([file]) => /\.m?js$/.test(file))
  const added = code.filter(([file, bytes]) => !isSame(bytes, last.get(file)))
  const count = (of: typeof code) => sumBy(of, ([, bytes]) => bytes.byteLength)

  return count(added) > count(code) / 2
}

const isSame = (bytes: Uint8Array, last: Uint8Array | undefined) =>
  last !== undefined && Buffer.compare(bytes, last) === 0
