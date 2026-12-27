export interface MemoryOptions {
  lifeMs: number
  /** When there are more, the oldest one goes. */
  most?: number
}

/** Cloudflare keeps a Worker running between requests, so this saves asking the same thing for every picture. */
export function createMemory<Value>({ lifeMs, most = 500 }: MemoryOptions) {
  const known = new Map<string, { value: Value; endsAt: number }>()

  return {
    read(key: string): Value | undefined {
      const entry = known.get(key)

      return entry && Date.now() < entry.endsAt ? entry.value : undefined
    },
    keep(key: string, value: Value): Value {
      const [oldest] = known.keys()

      if (known.size >= most && !known.has(key) && oldest !== undefined) {
        known.delete(oldest)
      }

      // A key that is set again would stay in its old place.
      known.delete(key)
      known.set(key, { value, endsAt: Date.now() + lifeMs })

      return value
    },
    forget(key: string) {
      known.delete(key)
    }
  }
}
