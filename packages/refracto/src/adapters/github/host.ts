import { z } from "zod"
import type { RepositoryHost } from "../../contracts/repositoryHost.ts"
import { githubApi } from "./api.ts"
import { githubBranchFiles } from "./branchFiles.ts"
import { checkGithubProof } from "./proof.ts"

const TOO_MANY_REQUESTS = 429
const SERVER_ERROR = 500

const repositorySchema = z.object({ permissions: z.object({ push: z.boolean() }) })

export function githubHost({ apiUrl }: { apiUrl?: string } = {}): RepositoryHost {
  return {
    name: "GitHub",
    async readAccess(token, repository) {
      const response = await githubApi({ repository, readToken: async () => token, apiUrl })()

      if (response.status === TOO_MANY_REQUESTS || response.status >= SERVER_ERROR) {
        return null
      }

      // GitHub leaves the permissions out when it doesn't know them.
      const { data } = repositorySchema.safeParse(await response.json().catch(() => null))

      return { canRead: response.ok, canPush: response.ok && data?.permissions.push === true }
    },
    checkProof: checkGithubProof,
    files: (token, repository) => githubBranchFiles({ repository, readToken: async () => token, apiUrl })
  }
}
