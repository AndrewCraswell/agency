import { expect, it } from "vite-plus/test"
import { createKeyStore, prepareProject } from "./fixtures/dashboard.ts"
import { listRuns, type RunsFlags } from "./runs.ts"

const RUNS = "/projects/shop/api/runs"
const USUAL = "state=review&state=capturing&state=approved&state=rejected&state=unchanged&state=closed&state=failed"
const now = () => new Date("2026-03-02T12:00:00Z")

const run = (outcome: string, title: string, number: number | null, id = `run-${number}`) => ({
  id,
  title,
  outcome,
  branch: "user/lydia/buttons",
  pullRequest: number === null ? null : { number, url: `https://github.com/contoso/shop/pull/${number}` },
  commit: { id: "9b1f0c4e7a52" },
  author: { name: "Lydia Bauer" },
  startedAt: "2026-03-02T10:00:00Z",
  counts: { changed: 3, approved: 1, rejected: 0, open: 2 }
})

async function prepare() {
  const { dashboard, keys, readOutput, clearOutput } = await prepareProject()

  const read = async (flags: RunsFlags = {}) => {
    clearOutput()
    await listRuns(flags, { keys, now })

    return readOutput()
  }

  return { dashboard, read }
}

it("sorts the runs by what they need, and leaves out the replaced ones", async () => {
  const { dashboard, read } = await prepare()
  dashboard.lists.set(`${RUNS}?limit=20&${USUAL}`, [
    run("capturing", "Taller header", null),
    run("approved", "Round corners", 141),
    run("review", "New buttons", 142),
    run("unchanged", "Faster tests", 140)
  ])

  const text = (await read()).replaceAll(/ {2,}/g, " | ")

  expect(text).toContain("Needs a review\n#142 | New buttons | Lydia Bauer | 2 hours ago\n\nTaking pictures\n")
  expect(text).toMatch(/Done\n#141 \| Round corners \| Lydia Bauer \| 2 hours ago \| \S+ Approved\n#140.*No changes\n/)
  expect(text).toContain("refracto status --run 142 | See what changed")
  expect(text).not.toContain("See older ones")
})

it("goes on until there are enough runs, and says how to see older ones", async () => {
  const { dashboard, read } = await prepare()
  const filters = "branch=buttons&author=Lydia+Bauer&state=review"

  dashboard.answers.set(`${RUNS}?limit=2&${filters}`, {
    headers: { link: `<?limit=2&${filters}&before=run-9>; rel="next"` },
    body: [run("review", "New buttons", 142)]
  })
  dashboard.answers.set(`${RUNS}?limit=1&branch=buttons&author=Lydia+Bauer&before=run-9&state=review`, {
    headers: { link: `<?limit=1&${filters}&before=run-5>; rel="next"` },
    body: [run("review", "Old buttons", 120)]
  })

  const flags = { branch: "buttons", author: "Lydia Bauer", state: "review", limit: 2 } as const
  const text = await read(flags)

  expect(text).toContain("Old buttons")
  expect(text).toContain(
    'refracto runs --branch buttons --author "Lydia Bauer" --state review --limit 2 --before run-5'
  )

  const { runs, next, project } = JSON.parse(await read({ ...flags, json: true }))
  expect(project).toEqual({ id: "shop", name: "Shop" })
  expect(next).toBe("run-5")
  expect(runs).toHaveLength(2)
  expect(runs[0]).toEqual({
    id: "run-142",
    state: "review",
    title: "New buttons",
    branch: "user/lydia/buttons",
    pullRequest: { number: 142, url: "https://github.com/contoso/shop/pull/142" },
    commit: "9b1f0c4e7a52",
    author: "Lydia Bauer",
    startedAt: "2026-03-02T10:00:00Z",
    counts: { changed: 3, approved: 1, rejected: 0, open: 2 },
    address: `${dashboard.address}/projects/shop/runs/run-142`
  })
})

it("asks for no more runs at once than the dashboard gives", async () => {
  const { dashboard, read } = await prepare()

  const page = (from: number, count: number) =>
    Array.from({ length: count }, (_, index) => run("approved", `Change ${from + index}`, from + index))

  dashboard.answers.set(`${RUNS}?limit=50&${USUAL}`, {
    headers: { link: `<?limit=50&before=run-50>; rel="next"` },
    body: page(1, 50)
  })
  dashboard.lists.set(`${RUNS}?limit=10&before=run-50&${USUAL}`, page(51, 10))

  expect(JSON.parse(await read({ limit: 60, json: true })).runs).toHaveLength(60)
})

it("says when it stopped before it had enough runs", async () => {
  const { dashboard, read } = await prepare()
  const answer = { headers: { link: `<?limit=20&before=run-9>; rel="next"` }, body: [] }
  dashboard.answers.set(`${RUNS}?limit=20&state=rejected`, { ...answer, body: [run("rejected", "Larger icons", 9)] })
  dashboard.answers.set(`${RUNS}?limit=19&before=run-9&state=rejected`, answer)

  const text = await read({ state: "rejected" })

  expect(text).toContain("There can be more. Only the newest runs were searched.")
  expect(text).toContain("refracto runs --state rejected --before run-9")
})

it("names the last run by its pull request while that is clear", async () => {
  const { dashboard, read } = await prepare()
  const headers = { link: `<?limit=2&before=run-0>; rel="next"` }

  const answer = (...runs: ReturnType<typeof run>[]) =>
    dashboard.answers.set(`${RUNS}?limit=2&${USUAL}`, { headers, body: runs })

  answer(run("review", "New buttons", 142), run("approved", "Links", 135))
  expect(await read({ limit: 2 })).toContain("refracto runs --limit 2 --before 135")

  // The newest run of this pull request is the first one, so its number would start too early.
  answer(run("capturing", "Links again", 135, "run-b"), run("approved", "Links", 135, "run-a"))
  expect(await read({ limit: 2 })).toContain("refracto runs --limit 2 --before run-0")

  answer(run("review", "New buttons", 142), run("approved", "On main", null))
  expect(await read({ limit: 2 })).toContain("refracto runs --limit 2 --before run-0")
})

it("lists what is older than the newest run of a pull request", async () => {
  const { dashboard, read } = await prepare()
  dashboard.lists.set(`${RUNS}?limit=1&pullRequest=135`, [run("approved", "Links", 135, "run-links")])
  dashboard.lists.set(`${RUNS}?limit=20&before=run-links&${USUAL}`, [run("approved", "Even older", 99)])

  expect(await read({ before: "135" })).toContain("Even older")
})

it("lists runs whose pull request ended with the others, and suggests no review", async () => {
  const { dashboard, read } = await prepare()
  dashboard.lists.set(`${RUNS}?limit=20&${USUAL}`, [run("closed", "Old buttons", 120)])

  const text = await read()

  expect(text).toMatch(/Done\n#120.*Closed\n/)
  expect(text).not.toContain("Needs a review")
  expect(text).not.toContain("refracto status --run")
})

it("says what an empty list means", async () => {
  const { dashboard, read } = await prepare()
  dashboard.lists.set(`${RUNS}?limit=20&${USUAL}`, [])
  dashboard.lists.set(`${RUNS}?limit=20&state=rejected`, [])

  const first = await read()
  expect(first).toContain("No runs yet")
  expect(first).toContain("refracto init")

  const filtered = await read({ state: "rejected" })
  expect(filtered).toContain("No runs like this")
  expect(filtered).not.toContain("refracto init")
})

it("takes another project by its name or ID", async () => {
  const { dashboard, read } = await prepare()
  const docs = { id: "docs1", name: "Docs", folder: "" }
  dashboard.lists.set("/api/projects?text=docs", [{ name: "Contoso", projects: [docs], teams: [] }])
  dashboard.lists.set(`/projects/docs1/api/runs?limit=20&${USUAL}`, [run("review", "New page", 3)])

  const text = await read({ project: "docs" })
  expect(text).toContain("New page")
  expect(text).toContain("refracto status --run 3 --project docs")

  dashboard.lists.set("/api/projects?text=docs1", [])
  dashboard.answers.set("/projects/docs1/api/project", { body: { name: "Docs" } })
  expect(await read({ project: "docs1" })).toContain("New page")

  dashboard.lists.set("/api/projects?text=nothing", [])
  await expect(read({ project: "nothing" })).rejects.toMatchObject({ code: "projectNotFound" })
})

it("says why there is no list", async () => {
  const { dashboard, read } = await prepare()

  dashboard.answers.set(`${RUNS}?limit=20&${USUAL}`, {
    status: 403,
    body: { message: "Only people who can read contoso/shop can open it.", code: "notAllowed" }
  })
  await expect(read()).rejects.toMatchObject({
    code: "notAllowed",
    message: "Only people who can read contoso/shop can open it."
  })

  dashboard.answers.clear()
  await expect(read()).rejects.toMatchObject({ code: "projectNotFound" })

  dashboard.tokens.clear()
  await expect(read()).rejects.toMatchObject({ code: "signInNeeded", next: "refracto login" })
  await expect(listRuns({}, { keys: createKeyStore().keys, now })).rejects.toMatchObject({ code: "signInNeeded" })

  dashboard.isDown = true
  await expect(read()).rejects.toMatchObject({ code: "dashboardNotAnswering" })
})
