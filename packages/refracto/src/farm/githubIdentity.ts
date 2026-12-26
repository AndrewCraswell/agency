/** How long before the end of a token to ask for the next one. GitHub's last five minutes. */
const RENEW_AFTER_MS = 4 * 60 * 1000

/**
 * Lets a GitHub workflow show which repository it belongs to, without any secret. GitHub signs a short text that says so. The
 * job needs the permission `id-token: write`, which GitHub never gives to a pull request from a fork.
 */
export function githubIdentity(
  audience: string,
  environment: Readonly<Record<string, string | undefined>> = process.env
): () => Promise<string> {
  let token: { value: Promise<string>; askedAt: number } | null = null

  return async () => {
    const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: secret } = environment

    if (!url || !secret) {
      throw new Error(
        "The farm needs a key. Pass `key` to `farmAt`. In a GitHub workflow, give the job the permission `id-token: write` instead."
      )
    }

    if (!token || Date.now() - token.askedAt > RENEW_AFTER_MS) {
      token = { value: requestToken(url, secret, audience), askedAt: Date.now() }
    }

    return `Bearer ${await token.value}`
  }
}

async function requestToken(url: string, secret: string, audience: string): Promise<string> {
  const address = new URL(url)
  address.searchParams.set("audience", audience)
  const response = await fetch(address, { headers: { authorization: `Bearer ${secret}` } })

  if (!response.ok) {
    throw new Error(`GitHub didn't say which repository this is. It answered with ${response.status}.`)
  }

  const { value }: { value: string } = await response.json()

  return value
}
