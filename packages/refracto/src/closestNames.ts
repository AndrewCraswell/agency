const MOST_NAMES = 3

/** The share of a name's letter pairs that another one needs to have, so that it can be what someone meant. */
const LEAST_IN_COMMON = 0.5

/** Finds the names that someone can have meant, the most likely first. Empty when nothing comes close. */
export function findClosestNames(typed: string, names: readonly string[]): string[] {
  const wanted = listPairs(typed)

  return [...new Set(names)]
    .flatMap((name) => {
      const pairs = listPairs(name)
      const inCommon = [...wanted].filter((pair) => pairs.has(pair)).length
      const found = inCommon / wanted.size

      // A part of a long name counts as close, and the name with the least around it comes first.
      return found >= LEAST_IN_COMMON ? [{ name, found, extra: pairs.size - inCommon }] : []
    })
    .toSorted((a, b) => b.found - a.found || a.extra - b.extra)
    .slice(0, MOST_NAMES)
    .map(({ name }) => name)
}

/** Lists the letters next to each other. A title such as `Forms/Button` then has the same ones as the ID made from it. */
function listPairs(name: string): Set<string> {
  const letters = `-${name.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, "-")}-`.replaceAll(/-+/g, "-")

  return new Set(Array.from({ length: letters.length - 1 }, (_, index) => letters.slice(index, index + 2)))
}
