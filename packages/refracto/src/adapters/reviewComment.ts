import type { CommentImage, CommentStory, PicturedStory, ReviewComment } from "../contracts/pullRequests.ts"
import type { PicturesToReview, RunSummary, StoryToReview } from "../contracts/reporter.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { isForkBranch } from "../forkBranch.ts"
import { formatShare } from "../formatShare.ts"
import { runAddress, storyAddress, storybookAddress } from "../reviewAddress.ts"
import { CARD_ACTIONS, nameCard } from "./commentCard.ts"
import { describeCommentPicture } from "./commentPicture.ts"

const MOST_PICTURES = 3
const MOST_LISTED = 20
const LONGEST_NAME = 80

/** A story can have several. The dashboard has an image for each. */
const TAGS = {
  failed: "Failed",
  removed: "Removed",
  new: "New",
  changed: "Changed",
  accessibility: "Accessibility",
  flaky: "Flaky"
}

/** What a comment is about, and what it can link to. */
export interface CommentSubject extends Pick<RunRecord, "id" | "branch" | "commit"> {
  /** The hosted dashboard, such as `https://refracto.example.com`. */
  dashboardUrl: string
  /** The dashboard can open the run's Storybook. */
  hasStorybook: boolean
}

/** The pictures aren't done yet, but the Storybook can already be opened. */
export function describeCapturing(subject: CommentSubject): ReviewComment {
  return describe(subject, { state: "capturing" })
}

/** The run ended without results. */
export function describeStopped(subject: CommentSubject, logUrl: string): ReviewComment {
  return describe(subject, { state: "stopped", link: { label: CARD_ACTIONS.stopped, url: logUrl } })
}

/** Nothing needs a review. Without results, the change touched nothing that the stories load. */
export function describeEnd(subject: CommentSubject, run: Pick<RunRecord, "results"> | null): ReviewComment {
  return run
    ? describe(subject, { state: "passed", stories: { toReview: 0, total: countStories(run) } })
    : describe(subject, { state: "passed", link: { label: "Open Refracto", url: subject.dashboardUrl } })
}

/** Shows what to review: pictures of the most urgent stories, and the names of the others. */
export function describeReview(
  subject: CommentSubject,
  run: Pick<RunRecord, "results">,
  { toReview }: Pick<RunSummary, "toReview">
): ReviewComment {
  const { dashboardUrl, id, branch } = subject
  const url = runAddress(dashboardUrl, id)
  const shown = toReview.filter(({ pictures }) => pictures !== null).slice(0, MOST_PICTURES)
  const listed = toReview.filter((story) => !shown.includes(story))
  const left = listed.length - MOST_LISTED

  return describe(subject, {
    state: "review",
    stories: { toReview: toReview.length, total: countStories(run) },
    pictured: shown.map((story) => addPictures(describeStory(story, url), story.pictures!, dashboardUrl)),
    listed: listed.slice(0, MOST_LISTED).map((story) => describeStory(story, url)),
    more: left > 0 ? { count: left, url } : null,
    // Nobody can approve a failure, so it must not stay hidden.
    canFoldList: !listed.some(({ reasons }) => reasons.includes("failed")),
    note: isForkBranch(branch)
      ? "This pull request comes from a fork. Approve its changes on your computer, and push them to the fork."
      : null
  })
}

function describe(
  { dashboardUrl, id, commit, hasStorybook }: CommentSubject,
  content: Omit<Partial<ReviewComment>, "title"> & Pick<ReviewComment, "state">
): ReviewComment {
  const { state, stories = null } = content

  return {
    dashboardUrl,
    title: nameCard({ state, stories }),
    commit: commit.slice(0, 7),
    stories,
    link: { label: CARD_ACTIONS[state], url: runAddress(dashboardUrl, id) },
    storybookUrl: hasStorybook ? storybookAddress(dashboardUrl, id) : null,
    pictured: [],
    listed: [],
    more: null,
    canFoldList: true,
    note: null,
    ...content
  }
}

/** A story can have several results, such as one for each size. */
function countStories({ results }: Pick<RunRecord, "results">): number {
  return new Set(results.map(({ storyId }) => storyId)).size
}

function describeStory(story: StoryToReview, reviewUrl: string): CommentStory {
  return {
    // The title starts with the component's group, which the dashboard doesn't show here either.
    component: shorten(story.title.split("/").at(-1)?.trim() || story.title),
    name: shorten(story.name),
    url: storyAddress(reviewUrl, story.storyId),
    tags: listTags(story),
    difference: story.difference === null ? null : formatShare(story.difference)
  }
}

function addPictures(
  story: CommentStory,
  { before, after, areas }: PicturesToReview,
  dashboardUrl: string
): PicturedStory {
  const addressOf = (hash: string) => `${dashboardUrl}${describeCommentPicture(hash, areas)}`

  return { ...story, before: before === null ? null : addressOf(before), after: addressOf(after) }
}

function listTags({ reasons, unstable }: StoryToReview): CommentImage[] {
  const names = Object.keys(TAGS).filter((key): key is keyof typeof TAGS => Object.hasOwn(TAGS, key))

  return names
    .filter((name) => (name === "flaky" ? unstable : reasons.includes(name)))
    .map((name) => ({ name, label: TAGS[name] }))
}

function shorten(name: string): string {
  const characters = Array.from(new Intl.Segmenter().segment(name), ({ segment }) => segment)

  return characters.length > LONGEST_NAME ? `${characters.slice(0, LONGEST_NAME).join("")}…` : name
}
