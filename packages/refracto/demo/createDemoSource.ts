import { mapValues, omit, orderBy, partition, uniqBy } from "es-toolkit"
import { plural } from "../src/plural.ts"
import type {
  Change,
  ComponentDetails,
  Issue,
  NamedPart,
  Notice,
  PassedRule,
  Picture,
  Problem,
  Project,
  Reviewer,
  ReviewSubmission,
  RunDetails,
  RunSummary,
  Shot,
  TestResult
} from "../src/review/model.ts"
import { notImplemented } from "../src/review/notImplemented.ts"
import type { ReviewSource } from "../src/review/source.ts"
import { countScreenshots, isOpenIssue, isShotWaiting, NO_DECISIONS } from "../src/review/verdicts.ts"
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
  | "browser"
  | "canChangeReview"
  | "changes"
  | "comparedWith"
  | "counts"
  | "isOnMain"
  | "neededApprovals"
  | "notCaptured"
  | "preview"
  | "reviewers"
  | "rules"
  | "storybook"
> & { changes: readonly DemoChange[] }
type DemoChange = Omit<Change, "failsOnMain" | "failure" | "issues" | "needsDecision" | "shots"> & {
  issues: readonly DemoIssue[]
  shots: readonly DemoShot[]
  test: TestResult | null
}
/** In the demo, an issue is the same in every mode that has it. */
type DemoIssue = Omit<Issue, "reasons" | "states"> & { isNew: boolean; ignoreReason?: string }
type DemoShot = Omit<Shot, "checkOffBy" | "hasFailed" | "parts" | "passedRules" | "test" | "toDecide">
type DemoNotice = Omit<Notice, "about" | "run" | "text"> & { runId: string }
type DemoComponent = Omit<ComponentDetails, "hasFlakyStory" | "openChange" | "stories"> & {
  stories: { id: string; name: string; file: string; pictures: Record<string, Picture> }[]
}

/** What axe checks in every story of the demo. */
const RULES: Readonly<Record<string, PassedRule & { elementCount: number }>> = data.rules
const PREVIEW_SIZE = 4
const MAIN_BRANCH = "main"
const BROWSER = "Chromium 151"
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
  const describeShot = (shot: DemoShot, { test, issues }: DemoChange): Shot => {
    const hasFailed = test?.hasFailed ?? false
    const found = issues.filter(({ boxes }) => boxes[shot.id])
    const undecided = found.some(({ isNew }) => isNew) ? "issues" : null
    const passed = omit(
      RULES,
      found.map(({ rule }) => rule)
    )

    return {
      ...shot,
      isNew: shot.before === null,
      hasFailed,
      toDecide: shot.isChanged || hasFailed ? "picture" : undecided,
      parts: shot.modeId.endsWith(DESKTOP) ? (parts[shot.storyId] ?? []) : [],
      test,
      passedRules: mapValues(passed, ({ elementCount }) => elementCount ?? 0),
      checkOffBy: null
    }
  }
  const describeFlaky = (id: string) => (flaky.has(id) ? { evidence: evidence[id] ?? null } : null)

  function describe(run: DemoRun): RunDetails {
    const changes = run.changes.map((change) => ({
      ...change,
      issues: change.issues.map(describeIssue),
      shots: change.shots.map((shot) => describeShot(shot, change)),
      needsDecision: true,
      failsOnMain: false,
      failure: null,
      flaky: describeFlaky(change.id)
    }))

    const hasAnswered = (myReviewOf(run.id)?.state ?? "waiting") !== "waiting"
    const isOnMain = run.branch === MAIN_BRANCH
    const [waiting, others] = partition(changes, (change) =>
      change.shots.some((shot) => isShotWaiting({ change, shot }, NO_DECISIONS))
    )

    return {
      ...run,
      changes,
      rules: RULES,
      notCaptured: null,
      storybook: project.storybook,
      isOnMain,
      browser: BROWSER,
      comparedWith: isOnMain ? null : MAIN_BRANCH,
      reviewers: reviewers.of(run.id),
      neededApprovals: teamSettings.neededApprovals(),
      canChangeReview: hasAnswered && (run.outcome === "review" || submitted.has(run.id)),
      counts: countScreenshots(changes, NO_DECISIONS),
      preview: [...waiting, ...others].slice(0, PREVIEW_SIZE)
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

    return [
      {
        ...notice,
        run: { id: runId, title },
        about: conversation ? place : plural(counts.changed, "screenshot"),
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
      const stopped = describe(run).changes.filter(({ issues }) => issues.some(isOpenIssue))
      const [first] = stopped
      const picture = first?.shots[0]?.after

      return toNow({
        problems,
        featuredIssueIds: data.featuredIssueIds,
        openByWeek: data.openByWeek,
        stopped:
          run.outcome === "review" && first && picture
            ? {
                count: stopped.flatMap(({ issues }) => issues.filter(isOpenIssue)).length,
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
      const hasRejected = run.changes.some(({ shots }) => shots.some(({ verdict }) => verdict === "rejected"))
      const verdict = hasRejected ? "rejected" : "approved"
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

function describeIssue({ isNew, ignoreReason, ...issue }: DemoIssue): Issue {
  const newState = ignoreReason ? "ignored" : "new"

  return {
    ...issue,
    states: mapValues({ ...issue.boxes }, () => (isNew ? newState : "known")),
    reasons: ignoreReason ? mapValues({ ...issue.boxes }, () => ignoreReason) : {}
  }
}

function applySubmission(changes: readonly DemoChange[], { verdicts, acceptedIssues }: ReviewSubmission): DemoChange[] {
  return changes.map((change) => ({
    ...change,
    shots: change.shots.map((shot) => ({ ...shot, verdict: verdicts[change.id]?.[shot.id] ?? shot.verdict })),
    issues: change.issues.map((issue) => ({
      ...issue,
      ignoreReason: acceptedIssues[change.id]?.[issue.id] ?? issue.ignoreReason
    }))
  }))
}
