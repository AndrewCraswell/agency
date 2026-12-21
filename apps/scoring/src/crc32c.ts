const polynomial = 0x82f6_3b78
const initial = 0xffff_ffff

// Reflected Castagnoli remainder for each possible low byte of the 32-bit register.
const remainders = Uint32Array.from({ length: 256 }, (_, value) => {
  const register = Uint32Array.of(value)

  for (let bit = 0; bit < 8; bit += 1) {
    const lowBit = register[0]! % 2
    register[0] = Math.floor(register[0]! / 2)

    if (lowBit) {
      Atomics.xor(register, 0, polynomial)
    }
  }

  return register[0]!
})

/** CRC-32C for a complete encoded message. Keep the register unsigned throughout. */
export function calculateCrc32c(bytes: Uint8Array): number {
  const register = Uint32Array.of(initial)

  for (const byte of bytes) {
    Atomics.xor(register, 0, byte)
    const lowByte = register[0]! % 256
    register[0] = Math.floor(register[0]! / 256)
    Atomics.xor(register, 0, remainders[lowByte]!)
  }

  return initial - register[0]!
}
