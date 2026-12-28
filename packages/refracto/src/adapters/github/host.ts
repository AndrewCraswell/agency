import { z } from "zod"
import type { RepositoryHost } from "../../contracts/repositoryHost.ts"
import { githubApi } from "./api.ts"
import { githubBranchFiles } from "./branchFiles.ts"
import { findGithubPullRequests } from "./findPullRequests.ts"
import { checkGithubProof } from "./proof.ts"
import { githubProposals } from "./proposals.ts"
import { githubRepositories } from "./repositories.ts"
import { githubWorkflowRuns } from "./workflowRuns.ts"

const NOT_SIGNED_IN = 401
const TOO_MANY_REQUESTS = 429
const SERVER_ERROR = 500

const repositorySchema = z.object({
  id: z.number().optional(),
  permissions: z.object({ push: z.boolean() }).optional(),
  private: z.boolean().optional()
})

export function githubHost({ apiUrl }: { apiUrl?: string } = {}): RepositoryHost {
  return {
    name: "GitHub",
    address: "github.com",
    async readAccess(token, { path, id }) {
      const response = await githubApi({ repository: path, readToken: async () => token, apiUrl })()

      if (response.status === TOO_MANY_REQUESTS || response.status >= SERVER_ERROR) {
        return null
      }

      if (response.status === NOT_SIGNED_IN) {
        return "expired"
      }

      // GitHub leaves the permissions out when it doesn't know them.
      const { data } = repositorySchema.safeParse(await response.json().catch(() => null))

      const canRead = response.ok && (id === undefined || String(data?.id) === id)

      return {
        canRead,
        canPush: canRead && data?.permissions?.push === true,
        isPrivate: canRead && data?.private === true
      }
    },
    checkProof: checkGithubProof,
    files: (token, repository) => githubBranchFiles({ repository, readToken: async () => token, apiUrl }),
    proposals: (token, repository) => githubProposals({ repository, readToken: async () => token, apiUrl }),
    findPullRequests: (token, repository, branches) =>
      findGithubPullRequests({ repository, readToken: async () => token, apiUrl }, branches),
    workflowRuns: (token, repository) => githubWorkflowRuns({ repository, readToken: async () => token, apiUrl }),
    repositories: (token) => githubRepositories({ readToken: async () => token, apiUrl })
  }
}
