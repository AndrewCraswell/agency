const ISSUER = "https://token.actions.githubusercontent.com"
const KEYS = `${ISSUER}/.well-known/jwks`

/** How long to wait before asking GitHub for its keys again. */
const LOOK_AGAIN_MS = 60_000

/** GitHub's clock and this one can differ a little. */
const LEEWAY_SECONDS = 30

export interface AccessOptions {
  /** The farm's own address. A token that a workflow got for another service doesn't work here. */
  audience: string
  key: string | undefined
  repositories: readonly string[]
}

interface Claims {
  iss: string
  aud: string
  exp: number
  nbf?: number
  repository: string
}

interface SigningKey extends JsonWebKey {
  kid: string
}

/** GitHub's keys, and when they were asked for. */
let known: { keys: Promise<readonly SigningKey[]>; askedAt: number } | null = null

/** Lets in who has the farm's key, and the workflows of its repositories on GitHub. */
export function createAccessCheck({ audience, key, repositories }: AccessOptions) {
  return async (authorization: string | null): Promise<boolean> => {
    const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : ""

    if (token === "") {
      return false
    }

    if (key && (await isSame(token, key))) {
      return true
    }

    const claims = repositories.length > 0 ? await readClaims(token).catch(() => null) : null
    const now = Date.now() / 1000

    return (
      claims !== null &&
      claims.iss === ISSUER &&
      claims.aud === audience &&
      claims.exp > now - LEEWAY_SECONDS &&
      (claims.nbf ?? 0) < now + LEEWAY_SECONDS &&
      repositories.includes(claims.repository)
    )
  }
}

/** Returns what GitHub says about a workflow, or null when GitHub didn't sign it. */
async function readClaims(token: string): Promise<Claims | null> {
  const [head = "", body = "", signature = ""] = token.split(".")
  const { alg, kid }: { alg: string; kid: string } = JSON.parse(decode(head).toString("utf8"))
  const signingKey = alg === "RS256" ? await findKey(kid) : undefined

  if (!signingKey) {
    return null
  }

  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }
  const key = await crypto.subtle.importKey("jwk", signingKey, algorithm, false, ["verify"])
  const isSigned = await crypto.subtle.verify(algorithm, key, decode(signature), Buffer.from(`${head}.${body}`))

  return isSigned ? JSON.parse(decode(body).toString("utf8")) : null
}

/**
 * GitHub changes its keys now and then, so an unknown one is worth another look. Anyone can send a token with a made-up key,
 * so there is only one look a minute.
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

async function readKeys(): Promise<readonly SigningKey[]> {
  try {
    const response = await fetch(KEYS)
    const { keys }: { keys: readonly SigningKey[] } = await response.json()

    return keys
  } catch (error) {
    known = null
    throw error
  }
}

const decode = (text: string) => Buffer.from(text, "base64url")

/** Compares the hashes, so that the time it takes says nothing about the key. */
async function isSame(a: string, b: string): Promise<boolean> {
  const [first, second] = await Promise.all(
    [a, b].map(async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", Buffer.from(text))))
  )

  return first!.every((byte, index) => byte === second![index])
}
