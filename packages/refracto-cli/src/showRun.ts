import { setTimeout as sleep } from "node:timers/promises"
import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import type { SlicedRun } from "@better-apps/refracto/contracts/slicedRun"
import { plural } from "@better-apps/refracto/plural"
import type { ReportProgress } from "@better-apps/refracto/project"
import { headOf, readSlices } from "@better-apps/refracto/slicedRun"
import { gatherNotes } from "./output.ts"
import { hasQuestions } from "./reviewQueue.ts"
import { STATE_ORDER, type StoryState } from "./screens/drawResult.ts"
import {
  countStoriesInStrip,
  drawFinishedRun,
  drawProgress,
  drawRunHeading,
  type CapturedStory,
  type ProgressView
} from "./screens/drawRun.ts"
import type { NextCommand } from "./screens/page.ts"
import { createLiveLines, type TextOutput } from "./terminal/createLiveLines.ts"
import type { Terminal, WindowSize } from "./terminal/terminal.ts"
import { findStates, firstLine, readPicture, viewRun } from "./viewRun.ts"

const FRAME_MS = 100

/** People can't look at pictures faster, and reading them takes time from the captures. */
const PICTURE_MS = 250

/** Before this, the first captures say little about the rest. */
const ESTIMATE_AFTER_MS = 3000

const SETTLED = new Set(["approved", "failingOnMain", "flaky", "unchanged"])

export interface RunScreen {
  report: ReportProgress
  /** Takes the progress away, also when the run stops early. */
  stop(this: void): void
}

/** The window that a run is shown in. Its size can change at any time. */
export interface RunWindow extends TextOutput {
  readSize(this: void): WindowSize
}

/** Shows a run in a terminal: first what happens, with the pictures as they are taken, and then the result. */
export function showRun(firstTerminal: Terminal, output: RunWindow): RunScreen {
  let terminal = firstTerminal
  const live = createLiveLines(output, terminal)
  const strip = createStrip(terminal)
  const print = (text: string) => output.write(`${text}\n`)
  const frames = setInterval(draw, FRAME_MS).unref()
  let view: ProgressView | null = null
  let stepStart = performance.now()
  let captureNote: string | null = null
  let hasHeading = false

  /** Someone can change the size of the window during a run. What is in it then has to be drawn again. */
  function fitWindow() {
    const size = output.readSize()

    if (size.columns !== terminal.columns || size.rows !== terminal.rows) {
      terminal = { ...terminal, ...size }
      strip.resize(terminal)
      live.resize(size)
    }
  }

  function draw() {
    if (!view) {
      return
    }

    fitWindow()

    const { captures } = view
    const elapsed = performance.now() - stepStart

    const msLeft =
      captures && captures.done > 0 && captures.done < captures.total && elapsed > ESTIMATE_AFTER_MS
        ? (elapsed / captures.done) * (captures.total - captures.done)
        : null

    const tick = Math.floor(performance.now() / FRAME_MS)
    const shown = { ...view, captures: captures && { ...captures, msLeft }, stories: strip.list(), tick }
    live.update(drawProgress(shown, terminal))
  }

  /** Ends the current step, and starts the next one. */
  function next(now: string, done?: string, captures: ProgressView["captures"] = null) {
    const time = performance.now()
    const steps = view?.done ?? []
    view = {
      done: done ? [...steps, { text: done, ms: time - stepStart }] : steps,
      now,
      captures,
      stories: [],
      tick: 0
    }
    stepStart = time
    draw()
  }

  function stop() {
    clearInterval(frames)
    strip.stop()
    fitWindow()
    live.clear()
    view = null
  }

  function showHeading({ project, branch }: Pick<RunRecord, "branch" | "project">) {
    if (!hasHeading) {
      print(drawRunHeading({ project: firstLine(project), branch: firstLine(branch) }, terminal))
      hasHeading = true
    }
  }

  return {
    stop,
    report(progress) {
      switch (progress.type) {
        case "started":
          showHeading(progress)

          return next("Finding the stories")
        case "building":
          return next("Building the Storybook")
        case "built":
          return next("Finding the stories", "Built the Storybook")
        case "capturing": {
          const { total, stories, modes, reason } = progress
          captureNote = reason && `Every story was captured, because ${reason}.`

          return next("Taking pictures", `Found ${plural(stories, "story", "stories")} in ${plural(modes, "mode")}`, {
            done: 0,
            total,
            msLeft: null
          })
        }

        case "storyCaptured":
          if (view?.captures) {
            view = { ...view, captures: { ...view.captures, done: view.captures.done + 1 } }
          }

          return strip.add(progress.result, progress.blobs)
        case "partSaved":
          stop()
          print(
            `   Saved part ${progress.part.index} of ${progress.part.count}. \`refracto ci merge\` joins the parts.`
          )

          return
        case "reported":
          stop()
          showHeading(headOf(progress.run))

          return viewFinishedRun(progress.run, captureNote).then((view) => {
            print(drawFinishedRun(view, terminal))
          })
        case "browsersClosing":
          print("\n   Waiting for browsers to close.")

          return
        case "captured":
        case "nothingToSave":
        case "storybookReady":
      }
    }
  }
}

/** Chooses which captured stories people see. Those with news come first, and the newest of them stay. */
function createStrip(terminal: Terminal) {
  let count = countStoriesInStrip(terminal)
  const seen = new Set<string>()
  let stories: readonly CapturedStory[] = []
  let waiting: { result: StoryResult; blobs: BlobStore }[] = []
  let isReading = false
  let isStopped = false

  function show(story: CapturedStory) {
    const unchanged = stories.findIndex(({ state }) => state === "unchanged")

    if (stories.length < count) {
      stories = [...stories, story]
    } else if (unchanged >= 0) {
      stories = stories.with(unchanged, story)
    } else {
      stories = [...stories.slice(1), story]
    }
  }

  async function read() {
    isReading = true

    for (let next = waiting.shift(); next && !isStopped; next = waiting.shift()) {
      const { result, blobs } = next
      // The run itself says what is wrong with a picture. This is only a look at it.
      const picture = await readPicture(result, blobs).catch(() => null)
      show({ id: firstLine(result.storyId), state: findShownState(result), picture })
      await sleep(PICTURE_MS, undefined, { ref: false })
    }

    isReading = false
  }

  return {
    list: () => stories,
    stop: () => void (isStopped = true),
    resize(resized: Terminal) {
      count = countStoriesInStrip(resized)
      stories = stories.slice(Math.max(0, stories.length - count))
    },
    add(result: StoryResult, blobs: BlobStore) {
      const isUnchanged = findShownState(result) === "unchanged"
      // A story can be unchanged in one mode, and have news in the next.
      const key = isUnchanged ? `${result.storyId}/unchanged` : result.storyId
      const hasRoom = stories.length + waiting.length < count

      if (count === 0 || seen.has(key) || (isUnchanged && (terminal.pictures === null || !hasRoom))) {
        return
      }

      seen.add(key)
      waiting = [...waiting, { result, blobs }].slice(-count)

      if (terminal.pictures === null) {
        waiting = []
        show({ id: firstLine(result.storyId), state: findShownState(result), picture: null })
      } else if (!isReading) {
        void read()
      }
    }
  }
}

function findShownState(result: StoryResult): CapturedStory["state"] {
  const state = findStates([result])[0]!

  return SETTLED.has(state) ? "unchanged" : state
}

async function viewFinishedRun(slices: SlicedRun, captureNote: string | null) {
  const run = headOf(slices)
  const facts = gatherNotes(run)
  let retried = 0
  let pictures = 0
  let stories = 0
  let hasOpen = false
  let hasSteps = false
  const counts: Partial<Record<StoryState, number>> = {}

  for await (const [slice] of readSlices(slices)) {
    facts.add(slice)
    const view = viewRun(slice)
    hasOpen ||= view.open.length > 0
    hasSteps ||= hasQuestions(slice)

    for (const state of STATE_ORDER) {
      const amount = view.counts[state]

      if (amount) {
        counts[state] = (counts[state] ?? 0) + amount
        stories += amount
      }
    }

    for (const { outcome, unchangedSince } of slice.results) {
      if (outcome.status === "captured" && outcome.visual.status === "unchanged" && outcome.visual.unstable) {
        retried++
      }

      if (outcome.status !== "removed" && unchangedSince === undefined) {
        pictures++
      }
    }
  }

  const { environmentChange, notes: runNotes, outdated } = facts.finish()

  const notes = [
    environmentChange,
    captureNote,
    ...runNotes,
    retried > 0 ? `${plural(retried, "picture was", "pictures were")} unstable, but matched on a second try.` : null,
    run.onlyStories ? "This run is only about the stories you named." : null,
    outdated && `Run ${outdated.command} to ${outdated.reason}`
  ]

  return {
    pictures,
    stories,
    // Node counts from the start of the process, so this covers everything the person waited for.
    ms: performance.now(),
    counts,
    notes: notes.filter((note) => note !== null),
    next: findNextCommands(run, hasOpen, hasSteps)
  }
}

function findNextCommands(run: RunRecord, hasOpen: boolean, hasSteps: boolean): NextCommand[] {
  if (!hasOpen) {
    return run.onlyStories ? [{ command: "refracto run", reason: "Check every story" }] : []
  }

  return [
    // Nobody can accept a failure, so `refracto review` has no question about it.
    hasSteps
      ? { command: "refracto review", reason: "Go through them" }
      : { command: "refracto status", reason: "See what is wrong" },
    { command: "refracto open", reason: "See them in the browser" }
  ]
}
