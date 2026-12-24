import { omit, orderBy, uniqBy } from "es-toolkit"
import { plural } from "../src/plural.ts"
import type {
  Change,
  ComponentDetails,
  NamedPart,
  Notice,
  Picture,
  Problem,
  Project,
  Reviewer,
  ReviewSubmission,
  RunDetails,
  RunSummary,
  Shot,
  Verdict
} from "../src/review/model.ts"
import { notImplemented } from "../src/review/notImplemented.ts"
import type { ReviewSource } from "../src/review/source.ts"
import collaboration from "./collaboration.json" with { type: "json" }
import crowd from "./crowd.json" with { type: "json" }
import data from "./data.json" with { type: "json" }
import { createDemoClock } from "./demoClock.ts"
import { createDemoConversations, type DemoConversation } from "./demoConversations.ts"
import { createDemoPeople } from "./demoPeople.ts"
import { createDemoReviewers } from "./demoReviewers.ts"
import { createDemoSettings } from "./demoSettings.ts"

type DemoRun = Omit<
  RunDetails,
  | "canChangeReview"
  | "changes"
  | "counts"
  | "isOnMain"
  | "neededApprovals"
  | "notCaptured"
  | "preview"
  | "reviewers"
  | "storybook"
> & { changes: readonly DemoChange[] }
type DemoChange = Omit<Change, "failsOnMain" | "failure" | "isUncompared" | "needsDecision" | "shots"> & {
  shots: readonly DemoShot[]
}
type DemoShot = Omit<Shot, "hasFailed" | "parts">
type DemoNotice = Omit<Notice, "about" | "run" | "text"> & { runId: string }
type DemoComponent = Omit<ComponentDetails, "hasFlakyStory" | "openChange" | "stories"> & {
  stories: { id: string; name: string; file: string; pictures: Record<string, Picture> }[]
}

const PREVIEW_SIZE = 4
const MAIN_BRANCH = "main"
const RUN_IN_REVIEW = "1042"
const RUN_IN_PROGRESS = "1044"
/** The end of the ID of every mode with a desktop's width, which is where the parts were measured. */
const DESKTOP = "-d"

export interface DemoOptions {
  /** Adds a run with many changes, many reviews at once, and a full inbox. */
  isCrowded?: boolean
}

/**
 * A made-up project that does everything the review app offers, held in memory. It is for working on the app without a
 * project of your own, and for its stories and tests.
 */
export function createDemoSource({ isCrowded = false }: DemoOptions = {}): ReviewSource {
  const { toDemoTime, toNow } = createDemoClock(data.now)
  const now = () => toDemoTime(new Date())
  const project = structuredClone(data.project) as unknown as Project
  const runs = structuredClone(
    isCrowded ? orderBy([...crowd.runs, ...data.runs], ["startedAt"], ["desc"]) : data.runs
  ) as unknown as DemoRun[]
  const components = data.components as unknown as DemoComponent[]
  const teamSettings = createDemoSettings(
    uniqBy(
      components.flatMap(({ owner }) => owner ?? []),
      ({ id }) => id
    ),
    isCrowded
  )
  const reviewers = createDemoReviewers(
    { ...collaboration.reviewers, ...(isCrowded && crowd.reviewers) } as unknown as Record<string, Reviewer[]>,
    now,
    teamSettings.neededApprovals
  )
  const conversations = createDemoConversations(
    [...collaboration.conversations, ...(isCrowded ? crowd.conversations : [])] as unknown as DemoConversation[],
    project.me,
    now
  )
  let notices = (isCrowded ? crowd.notices : collaboration.notices) as unknown as readonly DemoNotice[]
  const parts = collaboration.parts as unknown as Readonly<Record<string, readonly NamedPart[]>>
  const submitted = new Set<string>()
  const problems = data.problems as unknown as Problem[]
  const evidence: Readonly<Record<string, string>> = data.flakyEvidence
  const flaky = new Set(Object.keys(evidence))
  let settings = project.settings

  const myReviewOf = (runId: string) => reviewers.of(runId).find(({ person }) => person.id === project.me.id)
  const describeShot = (shot: DemoShot, hasFailed: boolean): Shot => ({
    ...shot,
    hasFailed,
    parts: shot.modeId.endsWith(DESKTOP) ? (parts[shot.storyId] ?? []) : []
  })
  const describeFlaky = (id: string) => (flaky.has(id) ? { evidence: evidence[id] ?? null } : null)

  function describe(run: DemoRun): RunDetails {
    const changes = run.changes.map((change) => ({
      ...change,
      shots: change.shots.map((shot) => describeShot(shot, change.test?.hasFailed ?? false)),
      needsDecision: true,
      failsOnMain: false,
      failure: null,
      isUncompared: false,
      flaky: describeFlaky(change.id)
    }))

    const hasAnswered = (myReviewOf(run.id)?.state ?? "waiting") !== "waiting"

    return {
      ...run,
      changes,
      notCaptured: null,
      storybook: project.storybook,
      isOnMain: run.branch === MAIN_BRANCH,
      reviewers: reviewers.of(run.id),
      neededApprovals: teamSettings.neededApprovals(),
      canChangeReview: hasAnswered && (run.outcome === "review" || submitted.has(run.id)),
      ...countChanges(changes, run, project)
    }
  }

  function describeNotice({ runId, ...notice }: DemoNotice): Notice[] {
    const run = findRun(runId)
    const { counts, title, changes } = describe(run)
    const conversation = notice.conversationId ? conversations.find(notice.conversationId) : undefined

    if (notice.conversationId && !conversation) {
      return []
    }

    const change = changes.find(({ id }) => id === conversation?.place?.changeId)
    const said = conversation?.messages.findLast(({ author, isDeleted }) => author.id === notice.by.id && !isDeleted)
    const place = change ? `${change.title} ${change.subtitle}` : "Whole run"
    const size = plural(counts.changed, run.unit, run.unit === "story" ? "stories" : "screenshots")

    return [
      {
        ...notice,
        run: { id: runId, title },
        about: conversation ? place : size,
        text: said?.text ?? title
      }
    ]
  }

  function findRun(id: string): DemoRun {
    const run = runs.find((candidate) => candidate.id === id)

    if (!run) {
      throw new Error("This run doesn’t exist.")
    }

    return run
  }

  /** Decides a run that waited only for someone who isn't needed anymore. */
  function judgeWaiting(runId: string) {
    const run = findRun(runId)

    if (run.outcome === "review") {
      run.outcome = reviewers.judge(runId)
    }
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
      toNow(
        runs.map(
          (run): RunSummary =>
            omit(describe(run), ["changes", "notCaptured", "progress", "failure", "storybook", "canChangeReview"])
        )
      ),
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
        ({ id: runId, outcome, changes }) =>
          outcome === "review" &&
          myReviewOf(runId)?.state === "waiting" &&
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
    readPreview: async () => null,
    async submitReview(runId, submission) {
      const run = findRun(runId)
      run.changes = applySubmission(run.changes, submission)
      const verdict = run.changes.some((change) => change.verdict === "rejected") ? "rejected" : "approved"
      reviewers.answer(runId, project.me.id, verdict)
      submitted.add(runId)
      run.outcome = reviewers.judge(runId)

      const { note, mentions = [] } = submission

      if (note) {
        conversations.addReviewNote(runId, verdict, { text: note, mentions, pictures: [] })
      }
    },
    async withdrawReview(runId) {
      reviewers.answer(runId, project.me.id, null)
      findRun(runId).outcome = "review"
    },
    startRun: async () => ({ runId: RUN_IN_PROGRESS }),
    runAgain: async () => ({ runId: RUN_IN_PROGRESS }),
    async setReviewer(runId, choice) {
      await reviewers.setReviewer(runId, choice)
      judgeWaiting(runId)
    },
    async removeReviewer(runId, personId) {
      await reviewers.removeReviewer(runId, personId)
      judgeWaiting(runId)
    },
    remindReviewer: reviewers.remindReviewer,
    listConversations: async (runId) => toNow(await conversations.listConversations(runId)),
    startConversation: conversations.startConversation,
    updateConversation: conversations.updateConversation,
    addMessage: conversations.addMessage,
    updateMessage: conversations.updateMessage,
    ...createDemoPeople(components),
    listNotices: async () => toNow(orderBy(notices.flatMap(describeNotice), ["createdAt"], ["desc"])),
    async setNoticesUnread(ids, isUnread) {
      notices = notices.map((notice) => (ids.includes(notice.id) ? { ...notice, isUnread } : notice))
    },
    async setFlaky(_runId, storyIds, isFlaky) {
      for (const id of storyIds) {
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
    ...teamSettings.actions,
    async updateReviewSettings(change) {
      await teamSettings.actions.updateReviewSettings(change)
      runs.forEach(({ id }) => judgeWaiting(id))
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
