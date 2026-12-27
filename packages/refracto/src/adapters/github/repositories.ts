import { limitAsync } from "es-toolkit"
import { z } from "zod"
import type { RepositoryFiles, RepositoryList } from "../../contracts/repositoryList.ts"
import { checkAnswer, type GithubAccess, githubApi, githubRequest } from "./api.ts"

const PAGE_SIZE = 100
const EMPTY_REPOSITORY = 409

/** One list can have 16 MB, and a Cloudflare Worker has 128 MB for everything. */
const LISTS_AT_ONCE = 4

const countSchema = z.object({ total_count: z.number() })

const installationsSchema = z.object({
  installations: z.array(
    z.object({
      id: z.number(),
      html_url: z.string(),
      suspended_at: z.string().nullish(),
      // A whole enterprise has no login, and no repositories of its own.
      account: z.object({ login: z.string(), avatar_url: z.string() }).nullable().catch(null)
    })
  )
})

const repositoriesSchema = z.object({
  repositories: z.array(
    z.object({
      id: z.number(),
      full_name: z.string(),
      html_url: z.string(),
      pushed_at: z.string().nullish(),
      archived: z.boolean().optional(),
      permissions: z.object({ push: z.boolean() }).optional()
    })
  )
})

const treeSchema = z.object({
  truncated: z.boolean(),
  tree: z.array(z.object({ path: z.string(), type: z.string(), sha: z.string() }))
})

const textsSchema = z.object({
  data: z.object({ repository: z.record(z.string(), z.object({ text: z.string().nullish() }).nullable()) })
})

/** Finds repositories with the token of a person who connected their GitHub account to Refracto's app. */
export function githubRepositories(access: GithubAccess): RepositoryList {
  const send = githubRequest(access)

  async function readPages<Page>(path: string, schema: z.ZodType<Page>): Promise<Page[]> {
    const readPage = async (page: number) => {
      const response = await send(`${path}?per_page=${PAGE_SIZE}&page=${page}`)
      await checkAnswer(response)

      return response.json()
    }

    const first = await readPage(1)
    const pages = Math.ceil(countSchema.parse(first).total_count / PAGE_SIZE)
    const others = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) }, (_, index) => readPage(index + 2)))

    return [first, ...others].map((page) => schema.parse(page))
  }

  return {
    async listAccounts() {
      const pages = await readPages("/user/installations", installationsSchema)

      return pages
        .flatMap(({ installations }) => installations)
        .flatMap(({ id, account, html_url: settingsUrl, suspended_at: suspendedAt }) =>
          account && !suspendedAt
            ? [{ id: String(id), name: account.login, pictureUrl: account.avatar_url, settingsUrl }]
            : []
        )
    },
    async listRepositories(accountId) {
      const path = `/user/installations/${encodeURIComponent(accountId)}/repositories`
      const pages = await readPages(path, repositoriesSchema)

      return pages
        .flatMap(({ repositories }) => repositories)
        .filter(({ archived }) => !archived)
        .map(({ id, full_name: fullName, html_url: url, pushed_at: pushedAt, permissions }) => ({
          id: String(id),
          path: fullName,
          url,
          changedAt: pushedAt ?? null,
          canPush: permissions?.push === true
        }))
        .toSorted((left, right) => (right.changedAt ?? "").localeCompare(left.changedAt ?? ""))
    },
    openFiles: (repository) => openFiles(repository, access)
  }
}

function openFiles(repository: string, access: GithubAccess): RepositoryFiles {
  const send = githubApi({ ...access, repository })

  const readTree = limitAsync(async (address: string) => {
    const response = await send(`git/trees/${address}`)

    if (response.status === EMPTY_REPOSITORY) {
      return { truncated: false, tree: [] }
    }

    await checkAnswer(response)

    return treeSchema.parse(await response.json())
  }, LISTS_AT_ONCE)

  /** GitHub cuts off the list of a very large repository. Then each folder is read on its own. */
  async function listFiles(tree: string, folder: string): Promise<string[]> {
    const everything = await readTree(`${tree}?recursive=1`)
    const { tree: entries } = everything.truncated ? await readTree(tree) : everything
    const files = entries.filter(({ type }) => type === "blob").map(({ path }) => `${folder}${path}`)

    if (!everything.truncated) {
      return files
    }

    const inFolders = await Promise.all(
      entries.filter(({ type }) => type === "tree").map(({ sha, path }) => listFiles(sha, `${folder}${path}/`))
    )

    return [...files, ...inFolders.flat()]
  }

  return {
    list: () => listFiles("HEAD", ""),
    async read(paths) {
      if (paths.length === 0) {
        return []
      }

      const [owner, name] = repository.split("/")
      const expressions = paths.map((path, index) => [`path${index}`, `HEAD:${path}`] as const)

      // One question for all files. Reading them one by one takes a request for each.
      const query = `query($owner: String!, $name: String!, ${expressions.map(([key]) => `$${key}: String!`).join(", ")}) {
        repository(owner: $owner, name: $name) {
          ${expressions.map(([key]) => `${key}: object(expression: $${key}) { ... on Blob { text } }`).join("\n")}
        }
      }`

      const response = await githubRequest(access)("/graphql", {
        method: "POST",
        body: JSON.stringify({ query, variables: { owner, name, ...Object.fromEntries(expressions) } })
      })

      await checkAnswer(response)

      const answer = textsSchema.safeParse(await response.json())

      if (!answer.success) {
        throw new Error(`GitHub didn't send the files of ${repository}.`)
      }

      return expressions.map(([key]) => answer.data.data.repository[key]?.text ?? null)
    }
  }
}
