import { z } from "zod"

/** How long to wait before asking for the keys again. */
const LOOK_AGAIN_MS = 60_000

/** The other clock and this one can differ a little. */
const LEEWAY_SECONDS = 30

const headSchema = z.object({ alg: z.string(), kid: z.string() })

/** Only a key for RS256 has `n` and `e`. */
const keySchema = z.object({ kid: z.string(), kty: z.string(), n: z.string().optional(), e: z.string().optional() })
const keysSchema = z.object({ keys: z.array(keySchema) })

const claimsSchema = z.looseObject({
  iss: z.string(),
  aud: z.string(),
  exp: z.number(),
  nbf: z.number().optional()
})

type SigningKey = z.infer<typeof keySchema>

export interface SignedNoteOptions {
  /** Who signs the notes. */
  issuer: string
  /** Where the issuer publishes its keys. */
  keysUrl: string
}

/**
 * Reads the notes that a service signs for its workflows, which are JSON Web Tokens. The returned function returns what a
 * note says. It returns null unless the issuer signed it for this audience and it is still valid. It rejects when the text is
 * no note at all, and when the issuer doesn't hand over its keys.
 */
export function createNoteReader({ issuer, keysUrl }: SignedNoteOptions) {
  let known: { keys: Promise<readonly SigningKey[]>; askedAt: number } | null = null

  async function readKeys(): Promise<readonly SigningKey[]> {
    try {
      const response = await fetch(keysUrl)

      return keysSchema.parse(await response.json()).keys
    } catch (error) {
      known = null
      throw error
    }
  }

  /**
   * Keys change now and then, so an unknown one is worth another look. Anyone can send a note with a made-up key, so there is
   * only one look a minute.
   */
  async function findKey(kid: string): Promise<SigningKey | undefined> {
    const find = async () => (await known?.keys)?.find((key) => key.kid === kid)
    const found = await find()

    if (found || (known && Date.now() - known.askedAt < LOOK_AGAIN_MS)) {
      return found
    }

    known = { keys: readKeys(), askedAt: Date.now() }

    return find()
  }

  async function isSigned(note: string): Promise<boolean> {
    const [head = "", body = "", signature = ""] = note.split(".")
    const { alg, kid } = headSchema.parse(JSON.parse(decode(head).toString("utf8")))
    const signingKey = alg === "RS256" ? await findKey(kid) : undefined

    if (!signingKey) {
      return false
    }

    const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }
    const key = await crypto.subtle.importKey("jwk", signingKey, algorithm, false, ["verify"])

    return crypto.subtle.verify(algorithm, key, decode(signature), Buffer.from(`${head}.${body}`))
  }

  return async (note: string, audience: string): Promise<z.infer<typeof claimsSchema> | null> => {
    if (!(await isSigned(note))) {
      return null
    }

    const claims = claimsSchema.parse(JSON.parse(decode(note.split(".")[1]!).toString("utf8")))
    const now = Date.now() / 1000

    return claims.iss === issuer &&
      claims.aud === audience &&
      claims.exp > now - LEEWAY_SECONDS &&
      (claims.nbf ?? 0) < now + LEEWAY_SECONDS
      ? claims
      : null
  }
}

const decode = (text: string) => Buffer.from(text, "base64url")
