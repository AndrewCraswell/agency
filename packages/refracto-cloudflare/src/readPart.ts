/** Reads one part of an address. Returns null for a broken one, such as `%zz`. */
export function readPart(part: string): string | null {
  try {
    return decodeURIComponent(part)
  } catch {
    return null
  }
}
