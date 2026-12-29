import { range } from "es-toolkit"
import type { Change, RunDetails, Shot, StoryFailure } from "../src/review/model.ts"
import type { ReviewSource } from "../src/review/source.ts"
import data from "./data.ts"
import { FIRST_RUN, PULL_REQUEST } from "./demoFirstRun.ts"
import { demoLastSteps } from "./demoLastSteps.ts"
import type { DemoComponent } from "./fixtures.ts"

const REPOSITORY = "contoso/web-ui"

const MODE = data.project.modes[0]!

/** What the stories are called that the demo has no picture of its own for. */
const MORE_NAMES = [
  "Small",
  "Large",
  "Disabled",
  "Focused",
  "With an icon",
  "With a long text",
  "Read-only",
  "In a form",
  "Right to left",
  "Compact"
]

/** The last story of these components. */
const FAILURES = new Map<string, StoryFailure & { name: string }>([
  [
    "Dialog",
    {
      name: "With video",
      label: "Took too long",
      title: "The story took too long",
      details: "The video never finished loading"
    }
  ],
  [
    "Menu",
    {
      name: "Async items",
      label: "Didn’t render",
      title: "The story didn’t render",
      details: "Error: items is not iterable\n    at Menu (src/menu/menu.tsx:41:18)"
    }
  ]
])

/** A project's first run, where every story is new. The demo keeps it apart, because its own project is older. */
export function createDemoFirstPictures(): Pick<ReviewSource, "loadLastSteps" | "loadReviewAccess"> & {
  load: () => RunDetails
  approve: () => void
} {
  const changes = data.components.flatMap(describeStories)
  let approvedAt: string | null = null

  return {
    load: () => describeRun(changes, approvedAt !== null),
    approve() {
      approvedAt = new Date().toISOString()
    },
    loadLastSteps: async () => (approvedAt === null ? null : demoLastSteps(approvedAt)),
    loadReviewAccess: async () => ({
      repository: { name: REPOSITORY, url: `https://github.com/${REPOSITORY}` },
      folder: "packages/design-system",
      refusal: null
    })
  }
}

function describeRun(changes: readonly Change[], isApproved: boolean): RunDetails {
  const open = isApproved ? 0 : changes.length

  return {
    id: FIRST_RUN,
    title: PULL_REQUEST.title,
    branch: "add-refracto",
    isOnMain: false,
    pullRequest: { number: PULL_REQUEST.number, url: PULL_REQUEST.url },
    commit: { id: "4be17c02", title: PULL_REQUEST.title },
    author: data.project.me,
    reviewers: [],
    neededApprovals: 1,
    outcome: isApproved ? "approved" : "review",
    startedAt: data.now,
    tookMs: 94_000,
    note: null,
    browser: null,
    comparedWith: null,
    counts: { changed: changes.length, approved: changes.length - open, rejected: 0, open },
    storyCount: changes.length,
    preview: changes.slice(0, 4),
    replacedBy: null,
    changes: isApproved ? changes.map(approve) : changes,
    rules: {},
    notCaptured: null,
    progress: null,
    failure: null,
    storybook: data.project.storybook,
    canChangeReview: false,
    isFirst: true
  }
}

function approve(change: Change): Change {
  const isKnown = change.failure !== null

  return {
    ...change,
    failsOnMain: isKnown,
    needsDecision: !isKnown,
    shots: change.shots.map((shot) =>
      isKnown ? { ...shot, toDecide: null } : { ...shot, verdict: "approved" as const }
    )
  }
}

function describeStories({ name, kind, owner, stories, storyCount }: DemoComponent): Change[] {
  return range(storyCount).map((index) => {
    const own = stories[index]
    const failure = index === storyCount - 1 ? FAILURES.get(name) : undefined
    const looks = own ?? stories[index % stories.length]!
    const position = index - stories.length
    const more = MORE_NAMES[position % MORE_NAMES.length] ?? ""
    const id = own?.id ?? `${name.toLowerCase().replaceAll(" ", "-")}--more-${position + 1}`

    const shot: Shot = {
      id: MODE.id,
      storyId: id,
      file: looks.file,
      modeId: MODE.id,
      modeName: MODE.name,
      modeSize: { width: MODE.width, height: MODE.height },
      example: null,
      after: failure ? null : (Object.values(looks.pictures)[0] ?? null),
      before: null,
      isNew: true,
      isChanged: true,
      toDecide: "picture",
      verdict: null,
      hasFailed: failure !== undefined,
      percent: null,
      areas: [],
      styles: null,
      parts: [],
      test: null,
      passedRules: null,
      checkOffBy: null
    }

    return {
      id,
      title: name,
      subtitle: failure?.name ?? own?.name ?? more,
      kind,
      status: "new",
      shots: [shot],
      size: null,
      spread: null,
      issues: [],
      needsDecision: true,
      failsOnMain: false,
      failure: failure ? { label: failure.label, title: failure.title, details: failure.details } : null,
      flaky: null,
      isUnstable: false,
      owner
    }
  })
}
