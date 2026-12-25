import { z } from "zod"
import type { RunSummary, StoryToReview } from "../contracts/reporter.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { formatShare } from "../formatShare.ts"
import { plural } from "../plural.ts"
import { runAddress, storyAddress, storybookAddress } from "../reviewAddress.ts"
import { describeCommentPicture } from "./commentPicture.ts"
import { checkAnswer, githubApi, type GithubApiOptions } from "./githubApi.ts"
import { isForkBranch } from "./githubBaselines.ts"

/** Refracto finds its own comment by this line, which GitHub doesn't show. */
const MARK = "<!-- refracto -->"

/** Who writes with the token that GitHub gives to a workflow. */
const AUTHOR = "github-actions[bot]"
const PAGE_SIZE = 100
const MOST_PICTURES = 3
const MOST_LISTED = 20
const LONGEST_NAME = 80

/** Each has an image of the same name. A story can have several, and the first one here is the furthest to the right. */
const TAGS = {
  failed: "Failed",
  removed: "Removed",
  new: "New",
  changed: "Changed",
  accessibility: "Accessibility",
  flaky: "Flaky"
}

const pullRequestsSchema = z.array(z.object({ number: z.int(), head: z.object({ sha: z.string() }) }))

const commentsSchema = z.array(
  z.object({
    id: z.int(),
    body: z.string().nullish(),
    user: z.object({ login: z.string() }).nullable()
  })
)

/** What a comment is about, and what it can link to. */
export interface CommentSubject extends Pick<RunRecord, "id" | "branch" | "commit"> {
  /** The hosted dashboard, such as `https://refracto.example.com`. */
  dashboardUrl: string
  /** The dashboard can open the run's Storybook. */
  hasStorybook: boolean
}

export interface GithubCommentOptions extends GithubApiOptions {
  /** Leaves out pull requests that don't have a comment yet. */
  isOnlyUpdate: boolean
}

/**
 * Writes on the pull request that the commit is the newest one of. It keeps one comment and changes it every time, so that
 * pushes don't fill the page. The token needs to be allowed to write to pull requests.
 */
export async function commentOnPullRequest(
  { branch, commit }: Pick<RunRecord, "branch" | "commit">,
  text: string,
  { isOnlyUpdate, ...options }: GithubCommentOptions
): Promise<void> {
  const { repository } = options
  const send = githubApi(options)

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
  const head = isForkBranch(branch) ? branch : `${owner}:${branch}`
  const pullRequests = await read(`pulls?state=open&head=${encodeURIComponent(head)}`, pullRequestsSchema)
  const body = JSON.stringify({ body: `${MARK}\n${text}` })

  // Someone can push again while a run is captured. The newer run then writes the comment.
  for (const { number } of pullRequests.filter(({ head: { sha } }) => sha === commit)) {
    const comment = await findComment(number)

    if (comment !== null) {
      await checkAnswer(await send(`issues/comments/${comment}`, { method: "PATCH", body }))
    } else if (!isOnlyUpdate) {
      await checkAnswer(await send(`issues/${number}/comments`, { method: "POST", body }))
    }
  }
}

/** The pictures aren't done yet, but the Storybook can already be opened. */
export function describeCapturing(subject: CommentSubject): string {
  return [
    heading(subject.dashboardUrl, "Taking pictures"),
    "",
    ...showButtons([storybookButton(subject)]),
    describeCommit(subject)
  ].join("\n")
}

/** The run ended without results. */
export function describeStopped(subject: CommentSubject, logUrl: string): string {
  return [
    heading(subject.dashboardUrl, "This run didn’t finish"),
    "",
    ...showButtons([storybookButton(subject)]),
    describeCommit(subject, `<a href="${logUrl}">open the log</a>`)
  ].join("\n")
}

/** Nothing needs a review. Without results, the change touched nothing that the stories load. */
export function describeEnd(subject: CommentSubject, hasResults: boolean): string {
  const { dashboardUrl, id } = subject

  return [
    heading(dashboardUrl, `Nothing to review ${image(dashboardUrl, "approved", "Approved", 20)}`),
    "",
    ...showButtons([storybookButton(subject)]),
    describeCommit(subject, hasResults ? `<a href="${runAddress(dashboardUrl, id)}">open the run</a>` : null)
  ].join("\n")
}

/** Shows what to review: pictures of the most urgent stories, and the names of the others. */
export function describeReview(
  subject: CommentSubject,
  { results }: Pick<RunRecord, "results">,
  { toReview }: Pick<RunSummary, "toReview">
): string {
  const { dashboardUrl, id, branch } = subject
  const total = new Set(results.map(({ storyId }) => storyId)).size
  const address = runAddress(dashboardUrl, id)
  const shown = toReview.filter(({ pictures }) => pictures !== null).slice(0, MOST_PICTURES)
  const listed = toReview.filter((story) => !shown.includes(story))

  return [
    heading(dashboardUrl, `${toReview.length} of ${plural(total, "story", "stories")} to review`),
    "",
    ...(shown.length > 0 ? [showPictures(shown, address, dashboardUrl), ""] : []),
    ...(listed.length > 0 ? [listStories(listed, address, dashboardUrl, shown.length === 0), ""] : []),
    ...showButtons([button(dashboardUrl, "review", "Open the review", address), storybookButton(subject)]),
    ...(isForkBranch(branch)
      ? ["This pull request comes from a fork. Approve its changes on your computer, and push them to the fork.", ""]
      : []),
    describeCommit(subject)
  ].join("\n")
}

/** GitHub gives every second row a darker background, which here is the one with the story's name. */
function showPictures(stories: readonly StoryToReview[], address: string, dashboardUrl: string): string {
  const rows = stories.flatMap((story) => {
    const { before, after, areas } = story.pictures!

    const show = (hash: string, label: string) => {
      const source = `${dashboardUrl}${describeCommentPicture(hash, areas)}`

      return `<a href="${storyAddress(address, story.storyId)}"><img src="${source}" width="360" alt="${label}"></a>`
    }

    return [
      describeStory(story, address, dashboardUrl),
      before === null
        ? `<tr><td colspan="2" align="center">${show(after, "The story")}</td></tr>`
        : `<tr><td width="50%" align="center">${show(before, "Before")}</td><td width="50%" align="center">${show(after, "After")}</td></tr>`
    ]
  })

  const header = stories.some(({ pictures }) => pictures!.before !== null)
    ? '<tr><th align="left">Before</th><th align="left">After</th></tr>'
    : '<tr><th align="left" colspan="2">Story</th></tr>'

  return ["<table>", header, ...rows, "</table>"].join("\n")
}

function listStories(
  stories: readonly StoryToReview[],
  address: string,
  dashboardUrl: string,
  isOnlyList: boolean
): string {
  const rest = stories.length - MOST_LISTED

  const table = [
    "<table>",
    ...stories.slice(0, MOST_LISTED).map((story) => describeStory(story, address, dashboardUrl)),
    ...(rest > 0 ? [`<tr><td colspan="2"><a href="${address}">${rest} more</a></td></tr>`] : []),
    "</table>"
  ].join("\n")

  if (isOnlyList) {
    return table
  }

  // Nobody can approve a failure, so it must not stay hidden.
  const open = stories.some(({ reasons }) => reasons.includes("failed")) ? " open" : ""

  return `<details${open}><summary>${plural(stories.length, "more story", "more stories")}</summary><br>\n\n${table}\n\n</details>`
}

/** A row with the story's name, then how much it changed, and its tags on the right, where they line up. */
function describeStory(story: StoryToReview, address: string, dashboardUrl: string): string {
  // The title starts with the component's group, which the dashboard doesn't show here either.
  const component = story.title.split("/").at(-1)?.trim() || story.title
  const link = `<a href="${storyAddress(address, story.storyId)}"><b>${toText(story.name)}</b></a>`
  const tags = listTags(story).map((tag) => image(dashboardUrl, tag, TAGS[tag], 20, "right"))
  const share = story.difference === null ? "" : formatShare(story.difference)

  return `<tr><td>${toText(component)} ${link}</td><td>${tags.join("")}${share}</td></tr>`
}

function listTags({ reasons, unstable }: StoryToReview): (keyof typeof TAGS)[] {
  const tags = Object.keys(TAGS).filter((key): key is keyof typeof TAGS => Object.hasOwn(TAGS, key))

  return tags.filter((tag) => (tag === "flaky" ? unstable : reasons.includes(tag)))
}

function heading(dashboardUrl: string, text: string): string {
  return `<h3>${image(dashboardUrl, "logo", "Refracto", 24)} ${text}</h3>`
}

function describeCommit({ commit }: CommentSubject, link: string | null = null): string {
  return `<sub>${[`Commit ${commit.slice(0, 7)}`, link].filter((part) => part !== null).join(", ")}</sub>`
}

function showButtons(buttons: readonly (string | null)[]): string[] {
  const shown = buttons.filter((each) => each !== null)

  return shown.length > 0 ? [shown.join(" "), ""] : []
}

function storybookButton({ dashboardUrl, id, hasStorybook }: CommentSubject): string | null {
  return hasStorybook ? button(dashboardUrl, "storybook", "Open Storybook", storybookAddress(dashboardUrl, id)) : null
}

function button(dashboardUrl: string, name: string, label: string, address: string): string {
  return `<a href="${address}">${image(dashboardUrl, name, label, 32)}</a>`
}

/** The dashboard shows these images to everyone, because GitHub has no sign-in there. */
function image(dashboardUrl: string, name: string, label: string, height: number, align = "absmiddle"): string {
  return `<img src="${dashboardUrl}/comment/${name}.svg" height="${height}" align="${align}" alt="${label}">`
}

/** Names come from the pull request. As character codes, nothing in them turns into a link, formatting, or a mention. */
function toText(name: string): string {
  const characters = Array.from(new Intl.Segmenter().segment(name), ({ segment }) => segment)
  const short = characters.length > LONGEST_NAME ? [...characters.slice(0, LONGEST_NAME), "…"] : characters

  return short
    .map((character) => (/[\p{L}\p{N} ]/u.test(character) ? character : `&#${character.codePointAt(0)};`))
    .join("")
}
