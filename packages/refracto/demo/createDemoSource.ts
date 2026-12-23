import { omit } from "es-toolkit"
import type {
  Change,
  ComponentDetails,
  Picture,
  Problem,
  Project,
  ReviewSubmission,
  RunDetails,
  RunSummary,
  Shot,
  Verdict
} from "../src/review/model.ts"
import { notImplemented } from "../src/review/notImplemented.ts"
import type { ReviewSource } from "../src/review/source.ts"
import data from "./data.json" with { type: "json" }
import { createDemoClock } from "./demoClock.ts"

type DemoRun = Omit<RunDetails, "changes" | "counts" | "isOnMain" | "preview"> & { changes: readonly DemoChange[] }
type DemoChange = Omit<Change, "failsOnMain" | "failure" | "isUncompared" | "needsDecision" | "shots"> & {
  shots: readonly Omit<Shot, "hasFailed">[]
}
type DemoComponent = Omit<ComponentDetails, "hasFlakyStory" | "openChange" | "stories"> & {
  stories: { id: string; name: string; file: string; pictures: Record<string, Picture> }[]
}

const PREVIEW_SIZE = 4
const MAIN_BRANCH = "main"
const RUN_IN_REVIEW = "1042"
const RUN_IN_PROGRESS = "1044"

/**
 * A made-up project that does everything the review app offers, held in memory. It is for working on the app without a
 * project of your own, and for its stories and tests.
 */
export function createDemoSource(): ReviewSource {
  const { toDemoTime, toNow } = createDemoClock(data.now)
  const project = structuredClone(data.project) as unknown as Project
  const runs = structuredClone(data.runs) as unknown as DemoRun[]
  const components = data.components as unknown as DemoComponent[]
  const problems = data.problems as unknown as Problem[]
  const evidence: Readonly<Record<string, string>> = data.flakyEvidence
  const flaky = new Set(Object.keys(evidence))
  let settings = project.settings

  const describeFlaky = (id: string) => (flaky.has(id) ? { evidence: evidence[id] ?? null } : null)

  function describe(run: DemoRun): RunDetails {
    const changes = run.changes.map((change) => ({
      ...change,
      needsDecision: true,
      failsOnMain: false,
      failure: null,
      isUncompared: false,
      shots: change.shots.map((shot) => ({ ...shot, hasFailed: Boolean(change.test?.failedCount) })),
      flaky: describeFlaky(change.id)
    }))

    return { ...run, changes, isOnMain: run.branch === MAIN_BRANCH, ...countChanges(changes, run, project) }
  }

  function findRun(id: string): DemoRun {
    const run = runs.find((candidate) => candidate.id === id)

    if (!run) {
      throw new Error("This run doesn’t exist.")
    }

    return run
  }

  function summarizeComponent(component: DemoComponent) {
    return {
      ...omit(component, ["stories", "modes", "versions"]),
      hasFlakyStory: component.stories.some(({ id }) => flaky.has(id))
    }
  }

  return {
    loadProject: async () => ({ ...project, settings }),
    listRuns: async () =>
      toNow(runs.map((run): RunSummary => omit(describe(run), ["changes", "comments", "progress", "failure"]))),
    async loadRun(id) {
      const run = runs.find((candidate) => candidate.id === id)

      return run ? toNow(describe(run)) : null
    },
    listComponents: async () => toNow(components.map(summarizeComponent)),
    async loadComponent(id) {
      const component = components.find((candidate) => candidate.id === id)

      if (!component) {
        return null
      }

      const { modes, versions, stories } = component
      const openRun = runs.find(
        ({ outcome, reviewer, changes }) =>
          outcome === "review" &&
          reviewer?.id === project.me.id &&
          changes.some(({ title }) => title === component.name)
      )
      const openChange = openRun?.changes.find(({ title }) => title === component.name)

      return toNow({
        ...summarizeComponent(component),
        modes,
        versions,
        stories: stories.map((story) => ({ ...story, isFlaky: flaky.has(story.id) })),
        openChange: openRun && openChange ? { runId: openRun.id, changeId: openChange.id } : null
      })
    },
    async loadAccessibility() {
      const run = findRun(RUN_IN_REVIEW)
      const stopped = run.changes.filter(({ issues }) => issues.some(({ isNew }) => isNew))
      const [first] = stopped
      const picture = first?.shots[0]?.after

      return toNow({
        problems,
        featuredIssueIds: data.featuredIssueIds,
        openByWeek: data.openByWeek,
        stopped:
          run.outcome === "review" && first && picture
            ? {
                count: stopped.flatMap(({ issues }) => issues.filter(({ isNew }) => isNew)).length,
                runId: run.id,
                runTitle: run.title,
                changeId: first.id,
                kind: first.kind,
                picture,
                boxes: first.issues[0]?.boxes[first.shots[0]?.id ?? ""] ?? []
              }
            : null
      })
    },
    listTeam: async () =>
      data.team.map(({ person, components: owned, minutesPerReview }) => ({
        person,
        minutesPerReview,
        components: components.filter(({ id }) => owned.includes(id))
      })),
    readPicture: async () => null,
    async submitReview(runId, submission) {
      const run = findRun(runId)
      run.changes = applySubmission(run.changes, submission)
      run.outcome = run.changes.some(({ verdict }) => verdict === "rejected") ? "rejected" : "approved"
    },
    startRun: async () => ({ runId: RUN_IN_PROGRESS }),
    runAgain: async () => ({ runId: RUN_IN_PROGRESS }),
    async assignReviewer(runId, personId) {
      findRun(runId).reviewer = data.team.find(({ person }) => person.id === personId)?.person ?? null
    },
    async addComment(runId, comment) {
      const run = findRun(runId)
      const id = crypto.randomUUID()
      run.comments = [...run.comments, { ...comment, id, author: project.me, createdAt: toDemoTime(new Date()) }]
    },
    async resolveComment(runId, commentId) {
      const run = findRun(runId)
      run.comments = run.comments.filter(({ id }) => id !== commentId)
    },
    async setFlaky(changeIds, isFlaky) {
      for (const id of changeIds) {
        if (isFlaky) {
          flaky.add(id)
        } else {
          flaky.delete(id)
        }
      }
    },
    async setAreaIgnored(runId, { changeId, shotId, area, isIgnored }) {
      const run = findRun(runId)
      const isSame = (other: readonly number[]) => other.join() === area.join()
      run.changes = run.changes.map((change) =>
        change.id === changeId
          ? {
              ...change,
              shots: change.shots.map((shot) =>
                shot.id === shotId
                  ? { ...shot, areas: isIgnored ? shot.areas.filter((other) => !isSame(other)) : [...shot.areas, area] }
                  : shot
              )
            }
          : change
      )
    },
    invite: async () => undefined,
    async saveSettings(next) {
      settings = next
    },
    signIn: async () => notImplemented("signIn")
  }
}

/** Counts the way the review server does: a story that is known to change on its own doesn't wait for anyone. */
function countChanges(
  changes: readonly Change[],
  { unit }: DemoRun,
  { screenshotCount, storyCount }: Project
): Pick<RunSummary, "counts" | "preview"> {
  const sum = (list: readonly Change[]) => list.reduce((total, { size }) => total + size, 0)
  const withVerdict = (verdict: Verdict) => changes.filter((change) => change.verdict === verdict)
  const open = changes.filter(({ verdict, flaky, issues }) => !verdict && (!flaky || issues.some(({ isNew }) => isNew)))

  return {
    counts: {
      changed: sum(changes),
      approved: sum(withVerdict("approved")),
      rejected: sum(withVerdict("rejected")),
      open: open.length,
      decided: changes.filter(({ verdict }) => verdict).length,
      total: unit === "screenshot" ? screenshotCount : storyCount
    },
    preview: [...open, ...changes.filter((change) => !open.includes(change))].slice(0, PREVIEW_SIZE)
  }
}

function applySubmission(changes: readonly DemoChange[], { verdicts, acceptedIssues }: ReviewSubmission): DemoChange[] {
  return changes.map((change) => ({
    ...change,
    verdict: verdicts[change.id] ?? change.verdict,
    issues: change.issues.map((issue) => ({
      ...issue,
      isNew: issue.isNew && !acceptedIssues[change.id]?.[issue.id]
    }))
  }))
}
