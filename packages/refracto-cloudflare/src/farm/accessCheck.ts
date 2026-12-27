import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"

export interface AccessOptions {
  /** The farm's own address. A proof that a run got for another service doesn't work here. */
  audience: string
  key: string | undefined
  /** Where the repositories are. */
  host: Pick<RepositoryHost, "checkProof">
  /** Their names there, such as `ada/shop`. */
  repositories: readonly string[]
}

/** Lets in who has the farm's key, and the runs of its repositories. */
export function createAccessCheck({ audience, key, host, repositories }: AccessOptions) {
  return async (authorization: string | null): Promise<boolean> => {
    const token = authorization?.startsWith("Bearer ") ? authorization.slice("Bearer ".length) : ""

    if (token === "") {
      return false
    }

    if (key && (await isSame(token, key))) {
      return true
    }

    const repository = repositories.length > 0 ? await host.checkProof(token, audience).catch(() => null) : null

    return repository !== null && repositories.includes(repository.path)
  }
}

/** Compares the hashes, so that the time it takes says nothing about the key. */
async function isSame(a: string, b: string): Promise<boolean> {
  const [first, second] = await Promise.all(
    [a, b].map(async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", Buffer.from(text))))
  )

  return first!.every((byte, index) => byte === second![index])
}
