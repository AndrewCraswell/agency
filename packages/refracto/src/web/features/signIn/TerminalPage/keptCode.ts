import { z } from "zod"

const KEY = "refracto-terminal-code"

const keptSchema = z.object({ code: z.string(), endsAt: z.number() })

/** Keeps the code while someone signs in, because the way back has no room for it. Only this tab can read it. */
export function keepCode(code: string, endsAt: number) {
  sessionStorage.setItem(KEY, JSON.stringify({ code, endsAt }))
}

export function readKeptCode(now = Date.now()): string | null {
  const { data: kept } = keptSchema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? "null"))

  return kept && kept.endsAt > now ? kept.code : null
}

export function forgetCode() {
  sessionStorage.removeItem(KEY)
}
