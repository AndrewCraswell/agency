import { describe, expect, it } from "vite-plus/test"
import { ExpiredConnectionError } from "../../contracts/expiredConnection.ts"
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

it("says when GitHub doesn't take the person's token any more", async () => {
  const github = await openGithub({ "/repos/contoso/shop": JSON.stringify({ message: "Bad credentials" }) }, 401)

  await expect(github.findPlace("contoso/shop")).rejects.toThrow(ExpiredConnectionError)
})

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

it("says which repository it is, where it is, and what its main branch is called", async () => {
  const github = await openGithub({
    "/repos/contoso/Shop": JSON.stringify({
      id: 7,
      full_name: "contoso/shop",
      html_url: "https://github.example/contoso/shop",
      default_branch: "trunk"
    })
  })

  expect(await github.findPlace("contoso/Shop")).toEqual({
    id: "7",
    path: "contoso/shop",
    url: "https://github.example/contoso/shop",
    mainBranch: "trunk",
    canPush: false,
    canAdminister: false
  })
})

it("says who can push to a repository, and who can change its rules", async () => {
  const place = { id: 7, full_name: "a/b", html_url: "https://github.example/contoso/shop", default_branch: "trunk" }

  const github = await openGithub({
    "/repos/contoso/shop": JSON.stringify({ ...place, permissions: { admin: true, push: true } }),
    "/repos/contoso/air": JSON.stringify({ ...place, permissions: { admin: false, push: true } }),
    "/repos/contoso/sea": JSON.stringify({ ...place, permissions: { admin: false, push: false } })
  })

  expect(await github.findPlace("contoso/shop")).toMatchObject({ canPush: true, canAdminister: true })
  expect(await github.findPlace("contoso/air")).toMatchObject({ canPush: true, canAdminister: false })
  expect(await github.findPlace("contoso/sea")).toMatchObject({ canPush: false, canAdminister: false })
})

describe("the checks that a branch requires", () => {
  const BRANCH = "/repos/contoso/shop/branches/release%2F1"
  const RULES = "/repos/contoso/shop/rules/branches/release%2F1?per_page=100"

  it("come from its rules and from the older protection", async () => {
    const github = await openGithub({
      [BRANCH]: JSON.stringify({ protection: { required_status_checks: { contexts: ["Test"] } } }),
      [RULES]: JSON.stringify([
        { type: "deletion" },
        { type: "pull_request", parameters: { required_approving_review_count: 1 } },
        { type: "required_status_checks", parameters: { required_status_checks: [{ context: "shop / Result" }] } }
      ])
    })

    expect(await github.listRequiredChecks("contoso/shop", "release/1")).toEqual(["Test", "shop / Result"])
  })

  it("are none in a repository without either", async () => {
    const github = await openGithub({ [BRANCH]: JSON.stringify({ protected: false }), [RULES]: "[]" })

    expect(await github.listRequiredChecks("contoso/shop", "release/1")).toEqual([])
  })

  it("fail when GitHub doesn’t answer, instead of looking like none", async () => {
    const github = await openGithub({ [BRANCH]: JSON.stringify({ protected: false }) })

    await expect(github.listRequiredChecks("contoso/shop", "release/1")).rejects.toThrow("GitHub answered with 404")
  })
})

describe("last month's pushes", () => {
  const change = (activityType: string, branch = "refs/heads/main") => ({ activity_type: activityType, ref: branch })

  /** Each page has the same changes, and leads to the next one. */
  async function openPages(pages: number, changes: ReturnType<typeof change>[]) {
    const apiUrl = await startHost(({ url = "", headers }) => {
      const { pathname, searchParams } = new URL(url, `http://${headers.host}`)
      const page = Number(searchParams.get("after") ?? "1")
      const isRight = pathname === "/repos/contoso/shop/activity" && searchParams.get("time_period") === "month"
      const next = `<http://${headers.host}${pathname}?time_period=month&after=${page + 1}>; rel="next"`

      return {
        status: isRight ? 200 : 404,
        headers: page < pages ? { link: next } : {},
        body: JSON.stringify(changes)
      }
    })

    return githubRepositories({ readToken: async () => "token-of-ada", apiUrl: apiUrl.replace(/\/$/, "") })
  }

  it("are counted on every page, with merges and new branches", async () => {
    const github = await openPages(3, [
      change("push"),
      change("force_push", "refs/heads/feature"),
      change("branch_creation", "refs/heads/feature"),
      change("pr_merge"),
      // None of these can start a run.
      change("branch_deletion", "refs/heads/feature"),
      change("push", "refs/tags/v1"),
      change("push", "refs/heads/gh-readonly-queue/main/pr-1")
    ])

    expect(await github.countPushes("contoso/shop")).toBe(12)
  })

  it("aren't counted when there are too many", async () => {
    const github = await openPages(Number.POSITIVE_INFINITY, [change("push")])

    await expect(github.countPushes("contoso/shop")).rejects.toThrow("Too much happened in contoso/shop")
  })
})
