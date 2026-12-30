import { mapValues, omit, orderBy, partition, pick, sumBy, uniqBy } from "es-toolkit"
import { plural } from "../src/plural.ts"
import { findReplacedRuns } from "../src/review/local/findReplacedRuns.ts"
import type {
  Issue,
  Notice,
  ProjectChecks,
  ReviewSubmission,
  RunDetails,
  RunSummary,
  Shot,
  StoryOutline
} from "../src/review/model.ts"
import { ReplacedRunError } from "../src/review/replacedRunError.ts"
import type { ReviewSource } from "../src/review/source.ts"
import { countScreenshots, isOpenIssue, isShotWaiting, NO_DECISIONS } from "../src/review/verdicts.ts"
import collaboration from "./collaboration.ts"
import crowd from "./crowd.ts"
import data from "./data.ts"
import { listDemoBranches } from "./demoBranches.ts"
import { createDemoClock } from "./demoClock.ts"
import { describeDemoCommit } from "./demoCommits.ts"
import { createDemoConversations } from "./demoConversations.ts"
import { createDemoDetails } from "./demoDetails.ts"
import { createDemoFirstPictures } from "./demoFirstPictures.ts"
import { FIRST_RUN } from "./demoFirstRun.ts"
import { createDemoNewProjects } from "./demoNewProjects.ts"
import { createDemoOrganization } from "./demoOrganization.ts"
import { createDemoOrganizationPeople, createDemoRoles } from "./demoOrganizationPeople.ts"
import { demoOrganizations } from "./demoOrganizations.ts"
import { createDemoMembers, createDemoPeople } from "./demoPeople.ts"
import { createDemoProjects } from "./demoProjects.ts"
import { createDemoReviewers } from "./demoReviewers.ts"
import { demoRunParts, nameReady } from "./demoRunParts.ts"
import { createDemoSettings } from "./demoSettings.ts"
import { createDemoTeams, type PlacedProject } from "./demoTeams.ts"
import type { DemoChange, DemoShot, DemoIssue, DemoRun, DemoComponent, DemoNotice } from "./fixtures.ts"
import { createReplacedRun, replacedRunConversation } from "./replacedRun.ts"

const PREVIEW_SIZE = 4
const MAIN_BRANCH = "main"
const BROWSER = "Chromium 151"
const RUN_IN_REVIEW = "1042"
const SAMPLE_SIZE = 3
const NOTICES_PER_PAGE = 10
const RUN_IN_PROGRESS = "1044"

/** Higher than the number of any other run. */
const FIRST_STARTED_RUN = 2000

/** The end of the ID of every mode with a desktop's width, which is where the parts were measured. */
const DESKTOP = "-d"

/** The projects whose repository the person can't push to. */
const ONLY_TO_LOOK_AT = new Set(["booking", "brand", "emails", "storefront"])

/** How many people the demo suggests to someone who can only look. */
const APPROVERS = 3

export interface DemoOptions {
  /** Adds a run with many changes, many reviews at once, and many notifications. */
  isCrowded?: boolean
}

/**
 * A made-up project that does everything the review app offers, held in memory. It is for working on the app without a
 * project of your own, and for its stories and tests.
 */
export function createDemoSource({ isCrowded = false }: DemoOptions = {}): ReviewSource {
  const { toDemoTime, toNow } = createDemoClock(data.now)
  const now = () => toDemoTime(new Date())
  const project = structuredClone(data.project)

  const replacedRun = createReplacedRun(data.runs.find(({ id }) => id === RUN_IN_REVIEW)!)

  const runs = structuredClone(
    orderBy([...(isCrowded ? crowd.runs : []), ...data.runs, replacedRun], ["startedAt"], ["desc"])
  )

  const components = data.components

  const teamSettings = createDemoSettings(
    uniqBy(
      components.flatMap(({ owner }) => owner ?? []),
      ({ id }) => id
    ),
    isCrowded
  )

  const reviewers = createDemoReviewers(
    { ...collaboration.reviewers, ...(isCrowded && crowd.reviewers) },
    now,
    teamSettings.neededApprovals
  )

  const conversations = createDemoConversations(
    [...collaboration.conversations, replacedRunConversation, ...(isCrowded ? crowd.conversations : [])],
    project.me,
    now
  )

  let notices = isCrowded ? crowd.notices : collaboration.notices
  const parts = collaboration.parts
  const submitted = new Set<string>()
  const problems = data.problems
  const evidence: Readonly<Record<string, string>> = data.flakyEvidence
  const flaky = new Set(Object.keys(evidence))

  let checks: ProjectChecks = {
    settings: { ignoreBelowPercent: 0.1, flakyAfterRuns: 3, blocksNewIssues: true },
    repository: "contoso/web-ui",
    proposal: null,
    refusal: null
  }

  let details = createDemoDetails(project.name)
  const organization = createDemoOrganization()
  /** Who can open the projects that someone moved. The demo's own project has that in its details. */
  const places = new Map<string, Pick<PlacedProject, "isOpenToEveryone" | "teamIds">>()

  const roles = createDemoRoles()
  const members = createDemoMembers()

  const teams = createDemoTeams({
    isCrowded,
    me: project.me.id,
    roles,
    members,
    readOrganization: organization.readName,
    listProjects: () => describeProjects().placed,
    placeProject(id, place) {
      if (id === details.id) {
        details = { ...details, ...place }
      } else {
        places.set(id, place)
      }
    }
  })

  const organizationPeople = createDemoOrganizationPeople({
    me: project.me.id,
    roles,
    members,
    teams,
    now,
    readOrganization: organization.readName,
    listProjects: () => describeProjects().placed.map(({ project: { id, name } }) => ({ id, name }))
  })

  const listTeams = () => teams.list().map((team) => ({ ...pick(team, ["id", "name"]), isMine: teams.isMine(team) }))

  const newProjects = createDemoNewProjects({
    isCrowded,
    readOrganization: organization.readName,
    listTeams,
    listProjects: () =>
      describeProjects()
        .search()
        .projects.map(({ project }) => project)
  })

  const firstPictures = createDemoFirstPictures()

  const myReviewOf = (runId: string) => reviewers.of(runId).find(({ person }) => person.id === project.me.id)

  const describeShot = (shot: DemoShot, { test, issues }: DemoChange): Shot => {
    const hasFailed = test?.hasFailed ?? false
    const found = issues.filter(({ boxes }) => boxes[shot.id])
    const undecided = found.some(({ isNew }) => isNew) ? "issues" : null
    const mode = project.modes.find(({ id }) => id === shot.modeId)

    const passed = omit(
      data.rules,
      found.map(({ rule }) => rule)
    )

    return {
      ...shot,
      modeName: mode?.name ?? shot.modeId,
      modeSize: mode ? pick(mode, ["width", "height"]) : null,
      isNew: shot.before === null,
      hasFailed,
      toDecide: shot.isChanged || hasFailed ? "picture" : undecided,
      parts: shot.modeId.endsWith(DESKTOP) ? (parts[shot.storyId] ?? []) : [],
      test,
      passedRules: mapValues(passed, ({ elementCount }) => elementCount),
      checkOffBy: null
    }
  }

  const describeFlaky = (id: string) => (flaky.has(id) ? { evidence: evidence[id] ?? null } : null)

  const describeChange = (change: DemoRun["changes"][number]) => ({
    ...change,
    issues: change.issues.map(describeIssue),
    shots: change.shots.map((shot) => describeShot(shot, change)),
    needsDecision: true,
    failsOnMain: false,
    failure: null,
    flaky: describeFlaky(change.id)
  })

  /** A few stories for the runs that changed none. */
  function describeSamples() {
    const approved = runs.filter(({ outcome }) => outcome === "approved").flatMap(({ changes }) => changes)

    return uniqBy(approved, ({ kind }) => kind)
      .slice(0, SAMPLE_SIZE)
      .map(describeChange)
  }

  function describe(run: DemoRun): RunDetails {
    const changes = run.changes.map(describeChange)

    const hasAnswered = (myReviewOf(run.id)?.state ?? "waiting") !== "waiting"
    const isOnMain = run.branch === MAIN_BRANCH
    const replacedBy = findReplacedRuns(runs).get(run.id) ?? null

    const [waiting, others] = partition(changes, (change) =>
      change.shots.some((shot) => isShotWaiting({ change, shot }, NO_DECISIONS))
    )

    return {
      ...run,
      outcome: replacedBy ? "replaced" : run.outcome,
      replacedBy,
      changes,
      rules: data.rules,
      notCaptured: null,
      storybook: project.storybook,
      commit: describeDemoCommit(run),
      isOnMain,
      browser: BROWSER,
      comparedWith: isOnMain ? null : MAIN_BRANCH,
      reviewers: reviewers.of(run.id),
      neededApprovals: teamSettings.neededApprovals(),
      canChangeReview: hasAnswered && (run.outcome === "review" || submitted.has(run.id)),
      isFirst: false,
      counts: countScreenshots(changes, NO_DECISIONS),
      storyCount: sumBy(changes, ({ size }) => (size === null ? 1 : Math.floor(size / project.modes.length))),
      preview: run.outcome === "unchanged" ? describeSamples() : [...waiting, ...others].slice(0, PREVIEW_SIZE)
    }
  }

  function describeNotice({ runId, conversationId, ...notice }: DemoNotice): Notice[] {
    const run = findRun(runId)
    const { storyCount, title, changes } = describe(run)
    const conversation = conversationId ? conversations.find(conversationId) : undefined

    if (conversationId && !conversation) {
      return []
    }

    const change = changes.find(({ id }) => id === conversation?.place?.changeId)
    const said = conversation?.messages.findLast(({ author, isDeleted }) => author.id === notice.by.id && !isDeleted)
    const place = change ? `${change.title} ${change.subtitle}` : "Whole run"

    return [
      {
        ...notice,
        project: { ...pick(details, ["id", "name"]), isOpen: true },
        run: { id: runId, title },
        conversation: conversation ? pick(conversation, ["id", "place"]) : null,
        about: conversation ? place : plural(storyCount, "story", "stories"),
        text: said?.text ?? title
      }
    ]
  }

  function refuseReplaced(id: string) {
    const newest = findReplacedRuns(runs).get(id)

    if (newest) {
      throw new ReplacedRunError(findRun(newest).title)
    }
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

  const describeProjects = () =>
    createDemoProjects({
      ...pick(details, ["name", "folder", "isOpenToEveryone", "teamIds"]),
      storyCount: project.storyCount,
      runs: runs.map(describe),
      components: components.map(summarizeComponent),
      isCrowded,
      organization: organization.readName(),
      teams,
      places,
      created: newProjects.listCreated(),
      deleted: newProjects.deleted
    })

  const listRuns = () =>
    runs.map((run): RunSummary =>
      omit(describe(run), [
        "canChangeReview",
        "changes",
        "failure",
        "isFirst",
        "notCaptured",
        "progress",
        "replacedBy",
        "storybook"
      ])
    )

  /** Stories have the names that runs show, such as "in a form". */
  async function loadRun(id: string): Promise<RunDetails | null> {
    if (id === FIRST_RUN) {
      return toNow(firstPictures.load())
    }

    const run = runs.find((candidate) => candidate.id === id)

    return run ? toNow(describe(run)) : null
  }

  function describeStories(): StoryOutline[] {
    const inReview = runs.filter(({ outcome }) => outcome === "review").toReversed()
    const names = new Map(runs.flatMap(({ changes }) => changes.map(({ id, subtitle }) => [id, subtitle] as const)))
    const open = new Map(inReview.flatMap((run) => run.changes.map(({ id }) => [id, run.id] as const)))

    return components.flatMap(({ id, name, kind, stories }) =>
      stories.map((story) => {
        const runId = open.get(story.id)

        return {
          id: story.id,
          name: names.get(story.id) ?? story.name.toLowerCase(),
          component: { id, name, kind },
          openChange: runId ? { runId, changeId: story.id } : null
        }
      })
    )
  }

  return {
    async loadSearchable() {
      const { projects, teams } = describeProjects().search()

      return {
        ...toNow({ projects, teams, runs: listRuns(), components: components.map(summarizeComponent) }),
        stories: describeStories(),
        findStoryPicture: async (storyId) => {
          const story = components.flatMap(({ stories }) => stories).find(({ id }) => id === storyId)

          return Object.values(story?.pictures ?? {})[0] ?? null
        }
      }
    },
    listProjects: async (text) => toNow(describeProjects().list(text)),
    loadTeamProjects: async (id) => toNow(describeProjects().loadTeam(id)),
    ...demoOrganizations,
    ...organization.actions,
    ...teams.actions,
    ...organizationPeople,
    listOrganizationPeople: async () => toNow(await organizationPeople.listOrganizationPeople()),
    loadOrganization: async () => toNow(await organization.actions.loadOrganization()),
    ...newProjects.actions,
    listRepositories: async (accountId) => toNow(await newProjects.actions.listRepositories(accountId)),
    findStorybooks: async (repository) => toNow(await newProjects.actions.findStorybooks(repository)),
    loadProject: async () => ({ ...project, name: details.name }),
    loadProjectDetails: async () => ({
      ...details,
      organization: { name: organization.readName(), teams: listTeams() }
    }),
    async updateProject(change) {
      details = { ...details, ...change }
    },
    listRuns: async () => toNow(listRuns()),
    // The demo has no saved runs, only what the pages show of them.
    findRuns: async () => ({ runs: toNow(listRuns()), next: null }),
    loadSavedRun: async () => null,
    loadReviewAccess: firstPictures.loadReviewAccess,
    async loadAccessTo(id) {
      const access = await firstPictures.loadReviewAccess()

      return ONLY_TO_LOOK_AT.has(id)
        ? { ...access, refusal: { reason: "cannotPush", message: "Only people who can push there can review." } }
        : access
    },
    loadLastSteps: firstPictures.loadLastSteps,
    loadRun,
    ...demoRunParts(loadRun),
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
    listApprovers: async () =>
      toNow(
        data.team
          .filter(({ person }) => person.id !== project.me.id)
          .slice(0, APPROVERS)
          .map(({ person }, index) => ({ person, approvedAt: data.runs[index + APPROVERS]?.startedAt ?? null }))
      ),
    readPicture: async () => null,
    readPreview: async () => null,
    async submitReview(runId, submission) {
      if (runId === FIRST_RUN) {
        firstPictures.approve()

        return
      }

      const run = findRun(runId)
      refuseReplaced(runId)
      run.changes = applySubmission(run.changes, nameReady(describe(run).changes, submission))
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
    async findBranches(text) {
      return toNow(listDemoBranches(runs).filter(({ name }) => name.includes(text)))
    },
    async startRun(branch) {
      const { title, author } = listDemoBranches(runs).find(({ name }) => name === branch) ?? {}
      const id = `${FIRST_STARTED_RUN + runs.length}`

      runs.unshift({
        ...findRun(RUN_IN_PROGRESS),
        id,
        branch,
        title: title ?? branch,
        author: author ?? null,
        startedAt: now(),
        progress: null
      })

      return { kind: "started", runId: id }
    },
    openStartPullRequest: async () => ({
      kind: "opened",
      pullRequest: {
        title: "Let people start Refracto by hand",
        number: 128_994,
        url: "https://github.com/contoso/web-ui/pull/128994"
      }
    }),
    runAgain: async () => ({ kind: "started", runId: RUN_IN_PROGRESS }),
    async setReviewers(runId, choice) {
      await reviewers.setReviewers(runId, choice)
      judgeWaiting(runId)
    },
    async removeReviewers(runId, personIds) {
      await reviewers.removeReviewers(runId, personIds)
      judgeWaiting(runId)
    },
    remindReviewer: reviewers.remindReviewer,
    listConversations: async (runId) => toNow(await conversations.listConversations(runId)),
    startConversation: conversations.startConversation,
    updateConversation: conversations.updateConversation,
    addMessage: conversations.addMessage,
    updateMessage: conversations.updateMessage,
    ...createDemoPeople(components, members),
    async listNotices(after) {
      const all = toNow(orderBy(notices.flatMap(describeNotice), ["createdAt"], ["desc"]))
      const start = all.findIndex((notice) => notice.id === after) + 1
      const shown = all.slice(start, start + NOTICES_PER_PAGE)

      return { notices: shown, next: start + shown.length < all.length ? (shown.at(-1)?.id ?? null) : null }
    },
    countUnreadNotices: async () => notices.flatMap(describeNotice).filter(({ isUnread }) => isUnread).length,
    async markNoticesRead(id) {
      notices = notices.map((notice) => (id === null || notice.id === id ? { ...notice, isUnread: false } : notice))
    },
    async setFlaky(runId, storyIds, isFlaky) {
      refuseReplaced(runId)

      for (const id of storyIds) {
        if (isFlaky) {
          flaky.add(id)
        } else {
          flaky.delete(id)
        }
      }
    },
    invite: async () => undefined,
    loadChecks: async () => checks,
    async openChecksPullRequest(settings) {
      const pullRequest = {
        title: `Change the Refracto settings of ${details.name}`,
        number: 128_995,
        url: "https://github.com/contoso/web-ui/pull/128995"
      }

      checks = { ...checks, proposal: { settings, pullRequest } }

      return { kind: "opened", pullRequest }
    },
    ...teamSettings.actions,
    async updateReviewSettings(change) {
      await teamSettings.actions.updateReviewSettings(change)
      runs.forEach(({ id }) => judgeWaiting(id))
    }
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
