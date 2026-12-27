import { expect, it } from "vite-plus/test"
import { startHost } from "../../fixtures/startHost.ts"
import { githubRepositories } from "./repositories.ts"

/** Stands in for GitHub. Answers each address with the JSON that the test says, and only to Ada. */
async function openGithub(answers: Record<string, string>, status = 200) {
  const apiUrl = await startHost(({ url = "", headers }) => {
    const answer = headers.authorization === "Bearer token-of-ada" ? answers[url] : undefined

    return answer === undefined
      ? { status: 404, body: JSON.stringify({ message: "Not Found" }) }
      : { status, body: answer }
  })

  return githubRepositories({ readToken: async () => "token-of-ada", apiUrl: apiUrl.replace(/\/$/, "") })
}

const file = (path: string) => ({ path, type: "blob", sha: `sha-of-${path}` })
const folder = (path: string) => ({ path, type: "tree", sha: `sha-of-${path}` })
const listOf = (...tree: ReturnType<typeof file>[]) => JSON.stringify({ truncated: false, tree })
const cutOffListOf = (...tree: ReturnType<typeof file>[]) => JSON.stringify({ truncated: true, tree })

interface RepositoryChanges {
  pushed_at?: string | null
  archived?: boolean
  permissions?: { push: boolean } | undefined
}

it("lists the accounts that let Refracto in", async () => {
  const account = (login: string) => ({ login, avatar_url: `https://pictures.example/${login}` })

  const github = await openGithub({
    "/user/installations?per_page=100&page=1": JSON.stringify({
      total_count: 3,
      installations: [
        { id: 7, html_url: "https://github.example/7", suspended_at: null, account: account("contoso") },
        { id: 8, html_url: "https://github.example/8", suspended_at: "2026-01-01T00:00:00Z", account: account("old") },
        { id: 9, html_url: "https://github.example/9", suspended_at: null, account: { slug: "a-whole-enterprise" } }
      ]
    })
  })

  expect(await github.listAccounts()).toEqual([
    {
      id: "7",
      name: "contoso",
      pictureUrl: "https://pictures.example/contoso",
      settingsUrl: "https://github.example/7"
    }
  ])
})

it("lists every repository of an account, with the newest changes first", async () => {
  const repository = (id: number, more: RepositoryChanges = {}) => ({
    id,
    full_name: `contoso/repository-${id}`,
    html_url: `https://github.example/contoso/repository-${id}`,
    pushed_at: `2026-01-01T00:00:${String(id % 60).padStart(2, "0")}Z`,
    archived: false,
    permissions: { push: false },
    ...more
  })

  const path = "/user/installations/7/repositories?per_page=100"

  const github = await openGithub({
    [`${path}&page=1`]: JSON.stringify({
      total_count: 102,
      repositories: [
        repository(1, { pushed_at: null }),
        repository(2, { archived: true }),
        ...Array.from({ length: 98 }, (_, index) => repository(index + 3))
      ]
    }),
    [`${path}&page=2`]: JSON.stringify({
      total_count: 102,
      repositories: [
        repository(101, { pushed_at: "2026-05-01T00:00:00Z", permissions: { push: true } }),
        repository(102, { pushed_at: "2026-04-01T00:00:00Z", permissions: undefined })
      ]
    })
  })

  const repositories = await github.listRepositories("7")

  expect(repositories).toHaveLength(101)
  expect(repositories.slice(0, 2)).toEqual([
    {
      id: "101",
      path: "contoso/repository-101",
      url: "https://github.example/contoso/repository-101",
      changedAt: "2026-05-01T00:00:00Z",
      canPush: true
    },
    {
      id: "102",
      path: "contoso/repository-102",
      url: "https://github.example/contoso/repository-102",
      changedAt: "2026-04-01T00:00:00Z",
      canPush: false
    }
  ])
  expect(repositories.at(-1)).toMatchObject({ id: "1", changedAt: null })
})

it("lists every file of a repository that is too large for one answer", async () => {
  const trees = "/repos/contoso/shop/git/trees"

  const github = await openGithub({
    [`${trees}/HEAD?recursive=1`]: cutOffListOf(file("README.md")),
    [`${trees}/HEAD`]: listOf(file("README.md"), folder("apps"), folder("docs")),
    [`${trees}/sha-of-apps?recursive=1`]: cutOffListOf(),
    [`${trees}/sha-of-apps`]: listOf(folder("web"), { ...file("linked"), type: "commit" }),
    [`${trees}/sha-of-web?recursive=1`]: listOf(folder("src"), file("src/index.ts")),
    [`${trees}/sha-of-docs?recursive=1`]: listOf(file("start.md"))
  })

  expect((await github.openFiles("contoso/shop").list()).toSorted()).toEqual([
    "README.md",
    "apps/web/src/index.ts",
    "docs/start.md"
  ])
})

it("finds no files in an empty repository", async () => {
  const github = await openGithub(
    { "/repos/contoso/new/git/trees/HEAD?recursive=1": JSON.stringify({ message: "Git Repository is empty." }) },
    409
  )

  expect(await github.openFiles("contoso/new").list()).toEqual([])
})

it("reads files in order, and has nothing for one that is missing or isn't text", async () => {
  const github = await openGithub({
    "/graphql": JSON.stringify({
      data: { repository: { path0: { text: "first" }, path1: null, path2: { text: null }, path3: {} } }
    })
  })

  expect(await github.openFiles("contoso/shop").read(["a.ts", "gone.ts", "logo.png", "src"])).toEqual([
    "first",
    null,
    null,
    null
  ])
})

it("says why GitHub refused", async () => {
  const github = await openGithub({
    "/graphql": JSON.stringify({
      data: { repository: null },
      errors: [{ message: "Could not resolve to a Repository" }]
    })
  })

  const files = github.openFiles("contoso/shop")

  await expect(files.list()).rejects.toThrow("GitHub answered with 404 (Not Found).")
  await expect(files.read(["a.ts"])).rejects.toThrow("GitHub didn't send the files of contoso/shop.")
})
