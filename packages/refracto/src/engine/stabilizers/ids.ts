import type { Stabilizer } from "../../contracts/stabilizer.ts"

/**
 * Generated IDs are the same every time. They mostly come from `crypto`, which has numbers of its own here, so using it
 * doesn't change what `Math.random` gives to a story.
 */
export const ids: Stabilizer = {
  beforePage() {
    let seed = 1

    crypto.getRandomValues = (array) => {
      if (array) {
        const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
        bytes.forEach((_byte, index) => {
          seed = (seed * 16_807) % 2_147_483_647
          bytes[index] = ((seed - 1) / 2_147_483_646) * 256
        })
      }

      return array
    }

    crypto.randomUUID = () => {
      const digits = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
        byte.toString(16).padStart(2, "0")
      ).join("")

      return `${digits.slice(0, 8)}-${digits.slice(8, 12)}-4${digits.slice(13, 16)}-a${digits.slice(17, 20)}-${digits.slice(20)}`
    }
  }
}
