import type { RepositoryAccess, RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { Permission, ProjectAccess } from "./projectAccess.ts"

const ACCESS_LIFE_MS = 5 * 60_000

export interface AccessByRepositoryOptions {
  host: Pick<RepositoryHost, "name" | "readAccess">
  /** The repository's name, such as `ada/shop`. */
  repository: string
}

/** Whoever can see the repository can open the project, and whoever can push to the repository can review. */
export function accessByRepository({ host, repository }: AccessByRepositoryOptions): ProjectAccess {
  // Cloudflare keeps a Worker running between requests, so this saves asking the host for every picture.
  const known = new Map<string, { access: RepositoryAccess; checkedAt: number }>()

  const withoutKey: Permission = {
    isGranted: false,
    status: 403,
    message: `You signed in without ${host.name}, so you can’t open the reviews of ${repository} yet.`
  }

  async function readAccess(token: string): Promise<RepositoryAccess | null> {
    const access = await host.readAccess(token, repository)

    if (access) {
      known.set(token, { access, checkedAt: Date.now() })
    }

    return access
  }

  function decide(access: RepositoryAccess | null, isAllowed: keyof RepositoryAccess, message: string): Permission {
    if (!access) {
      return {
        isGranted: false,
        status: 503,
        message: `${host.name} isn’t answering right now. Try again in a minute.`
      }
    }

    return access[isAllowed] ? { isGranted: true } : { isGranted: false, status: 403, message }
  }

  return {
    async canOpen({ token }) {
      if (token === null) {
        return withoutKey
      }

      const earlier = known.get(token)
      const isRecent = earlier && Date.now() - earlier.checkedAt < ACCESS_LIFE_MS

      return decide(
        isRecent ? earlier.access : await readAccess(token),
        "canRead",
        `You can’t see ${repository} on ${host.name}, so you can’t open its reviews.`
      )
    },
    async canReview({ token }) {
      if (token === null) {
        return withoutKey
      }

      return decide(
        await readAccess(token),
        "canPush",
        `Only people who can push to ${repository} can review its changes.`
      )
    }
  }
}
