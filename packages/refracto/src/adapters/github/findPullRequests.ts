import { z } from "zod"
import type { BranchPullRequest } from "../../contracts/branchPullRequest.ts"
import { isForkBranch } from "../../forkBranch.ts"
import { checkAnswer, githubRequest, type GithubApiOptions } from "./api.ts"

/** Forks can have a branch of the same name, and those come in the same list. */
const MOST_FOR_NAME = 20

/** A page waits for this, and works without it. */
const TIMEOUT_MS = 3000

const FIELDS = "nodes { number title state closedAt headRefOid headRepositoryOwner { login } }"

const pullRequestSchema = z.object({
  number: z.int(),
  title: z.string(),
  state: z.enum(["OPEN", "CLOSED", "MERGED"]),
  closedAt: z.string().nullable(),
  headRefOid: z.string(),
  headRepositoryOwner: z.object({ login: z.string() }).nullable()
})

const answerSchema = z.object({
  data: z.object({ repository: z.record(z.string(), z.object({ nodes: z.array(pullRequestSchema) })) })
})

/**
 * Finds the pull request of each branch, with one request for all of them. An open one counts before a closed one, and a newer
 * one before an older one. Branches that never had one are left out.
 */
export async function findGithubPullRequests(
  { repository, ...access }: GithubApiOptions,
  branches: readonly string[]
): Promise<ReadonlyMap<string, BranchPullRequest>> {
  if (branches.length === 0) {
    return new Map()
  }

  const [owner = "", name = ""] = repository.split("/")
  const heads = branches.map((branch) => (isForkBranch(branch) ? branch.split(":", 2) : [owner, branch]))
  const declared = heads.map((_, index) => `$head${index}: String!`).join(", ")

  const lists = heads
    .map(
      (_, index) =>
        `head${index}: pullRequests(headRefName: $head${index}, first: ${MOST_FOR_NAME}, orderBy: { field: CREATED_AT, direction: DESC }) { ${FIELDS} }`
    )
    .join(" ")

  const response = await githubRequest(access)("/graphql", {
    method: "POST",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      query: `query ($owner: String!, $name: String!, ${declared}) { repository(owner: $owner, name: $name) { ${lists} } }`,
      variables: { owner, name, ...Object.fromEntries(heads.map(([, head], index) => [`head${index}`, head])) }
    })
  })

  await checkAnswer(response)
  const { data } = answerSchema.parse(await response.json())

  return new Map(
    branches.flatMap((branch, index) => {
      const login = heads[index]?.[0]?.toLowerCase()

      const own = (data.repository[`head${index}`]?.nodes ?? []).filter(
        ({ headRepositoryOwner }) => headRepositoryOwner?.login.toLowerCase() === login
      )

      const found = own.find(({ state }) => state === "OPEN") ?? own[0]

      if (!found) {
        return []
      }

      const { number, title, state, closedAt, headRefOid: commit } = found

      return [[branch, { number, title, isOpen: state === "OPEN", closedAt, commit }] as const]
    })
  )
}
