import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vite-plus/test"
import { createResult, createRun, passedSummary } from "../../fixtures/results.ts"
import { createTemporaryFolder } from "../../fixtures/temporaryFolder.ts"
import { sliceRun } from "../../slicedRun.ts"
import { describeRun, githubActions } from "./actions.ts"

const github = githubActions()

async function readEvent<Event>(
  event: Event,
  names: { GITHUB_EVENT_NAME: string; GITHUB_REF_NAME: string; GITHUB_SHA: string }
) {
  const file = path.join(await createTemporaryFolder(), "event.json")
  await writeFile(file, JSON.stringify(event))

  return github.readChange({ GITHUB_EVENT_PATH: file, ...names })
}

function readPullRequest(head: { ref: string; label: string; repo: { full_name: string } | null }) {
  const event = { pull_request: { head: { sha: "abc", ...head }, base: { repo: { full_name: "shop/web" } } } }

  // For a pull request, GitHub checks out a temporary merge commit and gives its ID here.
  return readEvent(event, { GITHUB_EVENT_NAME: "pull_request", GITHUB_REF_NAME: "7/merge", GITHUB_SHA: "merge" })
}

describe("readChange", () => {
  it("names the pull request's own branch and commit", async () => {
    const repo = { full_name: "shop/web" }

    expect(await readPullRequest({ ref: "buttons", label: "shop:buttons", repo })).toEqual({
      branch: "buttons",
      commit: "abc"
    })
  })

  it("doesn't take a fork's main branch for the project's", async () => {
    const fork = { ref: "main", label: "ada:main" }
    const expected = { branch: "ada:main", commit: "abc" }

    expect(await readPullRequest({ ...fork, repo: { full_name: "ada/web" } })).toEqual(expected)
    expect(await readPullRequest({ ...fork, repo: null })).toEqual(expected)
  })

  it("names the change that an earlier workflow tested, and not the main branch that this one runs on", async () => {
    const readAfter = <Origin>(origin: Origin | null) =>
      readEvent(
        {
          repository: { full_name: "shop/web" },
          workflow_run: {
            id: 5,
            run_attempt: 1,
            run_started_at: "2026-01-01T00:00:00Z",
            html_url: "https://github.com/run",
            head_branch: "main",
            head_sha: "abc",
            head_repository: origin,
            head_commit: null
          }
        },
        { GITHUB_EVENT_NAME: "workflow_run", GITHUB_REF_NAME: "main", GITHUB_SHA: "newest" }
      )

    const ownedBy = (login: string) => ({ full_name: `${login}/web`, owner: { login } })

    expect(await readAfter(ownedBy("shop"))).toEqual({ branch: "main", commit: "abc" })
    expect(await readAfter(ownedBy("ada"))).toEqual({ branch: "ada:main", commit: "abc" })
    // The fork is gone.
    expect(await readAfter(null)).toEqual({ branch: "unknown:main", commit: "abc" })
    // Whatever this is, it isn't the project's own main branch.
    await expect(readAfter({})).rejects.toThrow("full_name")
  })

  it("reads a push from the environment", async () => {
    expect(await github.readChange({ GITHUB_REF_NAME: "main", GITHUB_SHA: "def" })).toEqual({
      branch: "main",
      commit: "def"
    })
  })
})

it("counts flaky stories in the summary, and lists none of them as changed or failed", async () => {
  const failed = { status: "failed", reason: "play", message: "", image: null, content: null } as const

  const markdown = await describeRun(sliceRun(createRun([createResult({ isFlaky: true, outcome: failed })])), {
    ...passedSummary,
    unchanged: 0,
    flaky: 1
  })

  expect(markdown).toContain("| Unchanged | Flaky |\n| ---: | ---: |\n| 0 | 1 |")
  expect(markdown).not.toContain("###")
})

describe("the summary", () => {
  afterEach(() => vi.unstubAllEnvs())

  it("lists what needs a review, with story names that can't become formatting", async () => {
    const file = path.join(await createTemporaryFolder(), "summary.md")
    vi.stubEnv("GITHUB_STEP_SUMMARY", file)
    const removed = createResult({ title: "Button", name: "`@ada`\n# Big", outcome: { status: "removed" } })
    const summary = { ...passedSummary, passed: false, total: 2, notCaptured: 1, removed: 1 }
    const kept = createResult({ unchangedSince: "7de85d5aa0c1" })
    await github.reporter.write(sliceRun(createRun([kept, removed])), summary, "unused")

    expect(await readFile(file, "utf8")).toBe(
      [
        "## Refracto: this change can't merge yet",
        "",
        "| Unchanged | Removed |",
        "| ---: | ---: |",
        "| 1 | 1 |",
        "",
        "1 result comes from commit 7de85d5. Nothing that those stories load has changed since, so they weren't captured again.",
        "",
        "### Removed",
        "",
        "- `Button / '@ada' # Big (default)`",
        "",
        ""
      ].join("\n")
    )
  })
})
