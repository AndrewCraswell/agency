import type { Stabilizer } from "../../contracts/stabilizer.ts"

/** `Math.random` gives the same numbers in the same order every time. */
export const randomness: Stabilizer = {
  beforePage() {
    let seed = 1

    Math.random = () => {
      seed = (seed * 16_807) % 2_147_483_647

      return (seed - 1) / 2_147_483_646
    }
  }
}
