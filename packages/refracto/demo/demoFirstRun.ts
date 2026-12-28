import type { CaptureProgress, FirstRun } from "../src/review/model.ts"
import data from "./data.ts"

/** The run that has the first pictures of a project that someone creates in the demo. */
export const FIRST_RUN = "900"

export const PULL_REQUEST = { title: "Add Refracto", number: 412, url: "https://github.com/contoso/web-ui/pull/412" }
const STORYBOOK_URL = "https://storybook.example.com"
const STORIES = data.project.storyCount
const SHOWN = 25

/** How many stories the demo is further each time that the page asks. */
const STORIES_AT_ONCE = 53
const STORIES_A_SECOND = 9

const pictures = data.components.flatMap(({ name, kind, picture }) => (picture ? [{ id: name, kind, picture }] : []))

export const WAITING_FOR_GITHUB: FirstRun = {
  step: "pullRequest",
  runId: null,
  pullRequest: null,
  buildSeconds: null,
  componentCount: null,
  progress: null,
  storybookUrl: null,
  problem: null
}

export const BUILDING_STORYBOOK: FirstRun = { ...WAITING_FOR_GITHUB, step: "storybook", pullRequest: PULL_REQUEST }

const FINDING_STORIES: FirstRun = {
  ...BUILDING_STORYBOOK,
  step: "stories",
  buildSeconds: 48,
  storybookUrl: STORYBOOK_URL
}

/** A run that has some of its pictures. */
export function takingPictures(done: number): FirstRun {
  const shownCount = Math.round((done / STORIES) * SHOWN)

  const progress: CaptureProgress = {
    done,
    total: STORIES,
    secondsLeft: Math.ceil((STORIES - done) / STORIES_A_SECOND),
    pictures: pictures.slice(0, shownCount)
  }

  return { ...FINDING_STORIES, step: "pictures", componentCount: data.components.length, progress }
}

/** The demo has no repository to wait for, so a project that someone creates in it moves on each time that the page asks. */
export function demoFirstRun(askedCount: number): FirstRun {
  const captures = Array.from({ length: STORIES / STORIES_AT_ONCE }, (_, index) =>
    takingPictures(index * STORIES_AT_ONCE)
  )

  const steps = [
    WAITING_FOR_GITHUB,
    WAITING_FOR_GITHUB,
    WAITING_FOR_GITHUB,
    BUILDING_STORYBOOK,
    BUILDING_STORYBOOK,
    FINDING_STORIES,
    ...captures
  ]

  return steps[askedCount] ?? { ...takingPictures(STORIES), step: null, runId: FIRST_RUN }
}
