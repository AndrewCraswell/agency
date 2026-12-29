export type Chance = ReturnType<typeof createChance>

/** The same numbers for the same seed, so that a failure can be repeated. */
export function createChance(seed: number) {
  let state = seed + 1

  const next = () => {
    state = (state * 48_271) % 2_147_483_647

    return state / 2_147_483_647
  }

  return {
    happens: (share: number) => next() < share,
    pick: <T>(from: readonly T[]) => from[Math.floor(next() * from.length)]!
  }
}
