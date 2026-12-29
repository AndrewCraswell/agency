import type { RepositoryAccess, RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import { createMemory } from "./memory.ts"
import { canCommit, notAnswering, readRepositoryAccess, type Permission, type ProjectAccess } from "./projectAccess.ts"
import type { Reviewer } from "./signIn.ts"

const ACCESS_LIFE_MS = 5 * 60_000

export interface AccessByRepositoryOptions {
  host: Pick<RepositoryHost, "address" | "name" | "readAccess">
  /** The repository's name, such as `ada/shop`. */
  repository: string
}

/** Whoever can see the repository can open the project, and whoever can push to the repository can review. */
export function accessByRepository({ host, repository }: AccessByRepositoryOptions): ProjectAccess {
  // Cloudflare keeps a Worker running between requests, so this saves asking the host for every picture.
  const known = createMemory<RepositoryAccess>({ lifeMs: ACCESS_LIFE_MS })

  /** Remembers what the host answers, for pages and reviews alike. */
  const remember = ({ id }: Reviewer): typeof host => ({
    ...host,
    async readAccess(token, name) {
      const access = await host.readAccess(token, name)

      return access instanceof Object ? known.keep(id, access) : access
    }
  })

  const canReview = (reviewer: Reviewer) => canCommit(reviewer, remember(reviewer), { path: repository })

  async function canOpen(reviewer: Reviewer): Promise<Permission> {
    const access =
      known.read(reviewer.id) ?? (await readRepositoryAccess(reviewer, remember(reviewer), { path: repository }))

    if (access === "silent") {
      return { isGranted: false, status: 503, message: notAnswering(host.name) }
    }

    return access instanceof Object && access.canRead
      ? { isGranted: true }
      : {
          isGranted: false,
          status: 403,
          message: `You can’t see ${repository} on ${host.name}, so you can’t open its reviews.`
        }
  }

  // A dashboard without a database has nowhere to save comments, so nobody asks for more than this here.
  // It has no organization either, and the repository tells everyone who can open it who wrote its commits.
  return { canOpen, canReview, canComment: canOpen, canResolve: canReview, canSeeAddresses: async () => true }
}
