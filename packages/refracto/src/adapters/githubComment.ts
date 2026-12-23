import { z } from "zod"
import type { RunSummary, StoryToReview } from "../contracts/reporter.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { formatShare } from "../formatShare.ts"
import { plural } from "../plural.ts"
import { checkAnswer, githubApi } from "./githubApi.ts"
import { isForkBranch } from "./githubBaselines.ts"

/** Refracto finds its own comment by this line, which GitHub doesn't show. */
const MARK = "<!-- refracto -->"
/** Who writes with the token that GitHub gives to a workflow. */
const AUTHOR = "github-actions[bot]"
const PAGE_SIZE = 100
const MOST_STORIES = 8
const LONGEST_NAME = 80

/** Tags for what is unusual, each with an image of the same name. A changed picture is the usual case, so it has none. */
const TAGS = { failed: "Failed", accessibility: "Accessibility", new: "New", removed: "Removed", flaky: "Flaky" }

const pullRequestsSchema = z.array(z.object({ number: z.int(), head: z.object({ sha: z.string() }) }))
const commentsSchema = z.array(
  z.object({
    id: z.int(),
    body: z.string().nullish(),
    user: z.object({ login: z.string() }).nullable()
  })
)

export interface GithubCommentOptions {
  repository: string
  /** Needs to be allowed to write to pull requests. */
  token: string
  /** The hosted dashboard, such as `https://refracto.example.com`. */
  dashboardUrl: string
  apiUrl?: string | undefined
}

/**
 * Links to the review from the run's pull request, if there is something to review. It keeps one comment and changes it
 * with each run, so that pushes don't fill the page, and says so once nothing is left.
 */
export async function commentOnPullRequest(
  run: RunRecord,
  summary: RunSummary,
  { repository, token, dashboardUrl, apiUrl }: GithubCommentOptions
): Promise<void> {
  const send = githubApi({ repository, readToken: async () => token, apiUrl })

  async function read<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    const response = await send(path)
    await checkAnswer(response)

    return schema.parse(await response.json())
  }

  async function findComment(pullRequest: number): Promise<number | null> {
    for (let page = 1; ; page += 1) {
      const path = `issues/${pullRequest}/comments?per_page=${PAGE_SIZE}&page=${page}`
      const comments = await read(path, commentsSchema)
      const own = comments.find(({ body, user }) => user?.login === AUTHOR && body?.startsWith(MARK))

      if (own || comments.length < PAGE_SIZE) {
        return own?.id ?? null
      }
    }
  }

  const owner = repository.split("/")[0]!
  const head = isForkBranch(run.branch) ? run.branch : `${owner}:${run.branch}`
  const pullRequests = await read(`pulls?state=open&head=${encodeURIComponent(head)}`, pullRequestsSchema)
  const text = summary.passed ? describeEnd(run, dashboardUrl) : describeReview(run, summary, dashboardUrl)
  const body = JSON.stringify({ body: text })

  // Someone can push again while a run is captured. The newer run then writes the comment.
  for (const { number } of pullRequests.filter(({ head: { sha } }) => sha === run.commit)) {
    const comment = await findComment(number)

    if (comment !== null) {
      await checkAnswer(await send(`issues/comments/${comment}`, { method: "PATCH", body }))
    } else if (!summary.passed) {
      await checkAnswer(await send(`issues/${number}/comments`, { method: "POST", body }))
    }
  }
}

function describeReview(run: RunRecord, { toReview }: RunSummary, dashboardUrl: string): string {
  const total = new Set(run.results.map(({ storyId }) => storyId)).size
  const address = `${dashboardUrl}/runs/${run.id}`
  const rest = toReview.length - MOST_STORIES
  const rows = toReview.slice(0, MOST_STORIES).map((story) => {
    const { storyId, title, name, difference } = story
    // The title starts with the component's group, which the dashboard doesn't show here either.
    const component = title.split("/").at(-1)?.trim() || title
    const link = `<a href="${address}/${encodeURIComponent(storyId)}"><b>${toText(component)}</b></a>`
    const tags = listTags(story).map((tag) => image(dashboardUrl, tag, TAGS[tag], 20))
    const share = difference === null ? [] : [formatShare(difference)]

    return `| ${link} ${toText(name)} | ${[...tags, ...share].join(" ")} |`
  })

  return [
    MARK,
    heading(dashboardUrl, `${toReview.length} of ${plural(total, "story", "stories")} to review`),
    "",
    "| Story | Result |",
    "| :--- | ---: |",
    ...rows,
    ...(rest > 0 ? [`| <a href="${address}">${rest} more</a> | |`] : []),
    "",
    `<a href="${address}">${image(dashboardUrl, "review", "Open the review", 32)}</a>`,
    "",
    ...(isForkBranch(run.branch)
      ? ["This pull request comes from a fork. Approve its changes on your computer, and push them to the fork.", ""]
      : []),
    `<sub>Commit ${run.commit.slice(0, 7)}</sub>`
  ].join("\n")
}

function listTags({ reasons, unstable }: StoryToReview): (keyof typeof TAGS)[] {
  return [...reasons.filter((reason) => reason !== "changed"), ...(unstable ? (["flaky"] as const) : [])]
}

function describeEnd(run: RunRecord, dashboardUrl: string): string {
  const address = `${dashboardUrl}/runs/${run.id}`

  return [
    MARK,
    heading(dashboardUrl, `Nothing left to review ${image(dashboardUrl, "approved", "Approved", 20)}`),
    "",
    `<sub>Commit ${run.commit.slice(0, 7)}, <a href="${address}">open the run</a></sub>`
  ].join("\n")
}

function heading(dashboardUrl: string, text: string): string {
  return `<h3>${image(dashboardUrl, "logo", "Refracto", 24)} ${text}</h3>`
}

/** The dashboard shows these images to everyone, because GitHub has no sign-in there. */
function image(dashboardUrl: string, name: string, label: string, height: number): string {
  return `<img src="${dashboardUrl}/comment/${name}.svg" height="${height}" align="absmiddle" alt="${label}">`
}

/** Names come from the pull request. As character codes, nothing in them turns into a link, formatting, or a mention. */
function toText(name: string): string {
  const characters = [...name]
  const short = characters.length > LONGEST_NAME ? [...characters.slice(0, LONGEST_NAME), "…"] : characters

  return short
    .map((character) => (/[\p{L}\p{N} ]/u.test(character) ? character : `&#${character.codePointAt(0)};`))
    .join("")
}
