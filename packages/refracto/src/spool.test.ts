import { expect, it } from "vite-plus/test"
import { createSpool } from "./spool.ts"

it("reads results out of order, including one spanning several buffers and a split UTF-8 character", () => {
  const spool = createSpool()

  try {
    const before = "a".repeat(256 * 1024 - 1)
    const large = "🎨".repeat(150000)
    const first = spool.append(before)
    const crossing = spool.append(large)
    const last = spool.append("last")
    expect(spool.read(last)).toBe("last")
    expect(spool.read(crossing)).toBe(large)
    expect(spool.read(first)).toBe(before)
    expect(spool.read(last)).toBe("last")
  } finally {
    spool.close()
  }
})
