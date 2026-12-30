import path from "node:path"
import { compact, filterAsync, maxBy, omit, once, orderBy, pick, uniq } from "es-toolkit"
import { DEFAULT_CHECKS, type Checks } from "../../checks.ts"
import type { BlobStore } from "../../contracts/blobStore.ts"
import type { RecordStore } from "../../contracts/recordStore.ts"
import type { Author, RunRecord } from "../../contracts/runRecord.ts"
import type { StartedRun } from "../../contracts/startedRun.ts"
import { DecisionRefusedError } from "../../decisionRefused.ts"
import {
  saveAnswer,
  saveSettled,
  saveSharedFlakyMark,
  settle,
  takeAnswerBack,
  type Asked,
  type Panel
} from "../../engine/answers.ts"
import { readBlob } from "../../engine/blobs.ts"
import {
  applyDecisions,
  holdsBackApprovals,
  saveDecisions,
  saveFlakyMark,
  saveReview,
  takeReviewBack,
  type Checkout,
  type ReviewDecision
} from "../../engine/decisions.ts"
import { isFirstRun } from "../../engine/firstRun.ts"
import { passes, summarizeRun } from "../../engine/gate.ts"
import { MAIN_BRANCHES } from "../../engine/mainBranch.ts"
import { rehearse } from "../../engine/rehearse.ts"
import { createRunId } from "../../engine/runParts.ts"
import type { BriefStore, RunBrief } from "../briefStore.ts"
import { ClosedRunError } from "../closedRunError.ts"
import type { CommentStore, DiscussedRun } from "../commentStore.ts"
import type {
  Approver,
  Conversation,
  Person,
  ReviewSubmission,
  RunDetails,
  RunOutcome,
  RunStorybook,
  RunSummary
} from "../model.ts"
import { notImplemented } from "../notImplemented.ts"
import { findProjects } from "../projects.ts"
import { ReplacedRunError } from "../replacedRunError.ts"
import type { AskedReviewer, ReviewedRun, ReviewerStore } from "../reviewerStore.ts"
import type { ReviewSource, SavedRun } from "../source.ts"
import { pickView, toApprovedState } from "./briefRun.ts"
import { briefsOf } from "./briefsOf.ts"
import { countByWeek, describeProblems, pickFeatured } from "./describeAccessibility.ts"
import { describeComponent, groupByComponent, listComponents } from "./describeComponents.ts"
import { describeOwnProject } from "./describeOwnProject.ts"
import { describePerson } from "./describePerson.ts"
import { describeProjectModes } from "./describeProjectModes.ts"
import type { Reviewing } from "./describeReviewers.ts"
import { describeReviewNote } from "./describeReviewNote.ts"
import { describeRun, summarizeForReview, summarizeView, titleOf } from "./describeRun.ts"
import { describeStartedRun, isCapturing, isRecent } from "./describeStartedRun.ts"
import { describeStories } from "./describeStories.ts"
import { describeStory } from "./describeStory.ts"
import { findMainRun } from "./findOpenViolations.ts"
import { findReplacedRuns, isUnanswered, listWaitingRuns } from "./findReplacedRuns.ts"
import { findRuns, matches } from "./findRuns.ts"
import { listPastApprovers } from "./listPastApprovers.ts"
import { createPictureFinder } from "./pictures.ts"
import { showOwnDecisions, viewRunAs } from "./showOwnDecisions.ts"
import { toDecisions } from "./toDecisions.ts"

/** Enough history for the eight weeks that the accessibility page shows, in a project that runs a few times a day. */
const MANY_RUNS = 200
const HASH = /^[\da-f]{64}$/

/** Someone who has to ask picks one of them, so more wouldn't help. */
const MOST_APPROVERS = 3

/** Usually the first one of them has already replaced the run. */
const NEWER_AT_ONCE = 10

/** How many approved changes the page of a component shows. */
const MOST_VERSIONS = 20

/** For a list that only shows what the components look like. */
const NO_NEWS = { inReview: new Set<string>(), changeDates: new Map<string, string>() }

/** More than a team captures at the same time. */
const MOST_STARTED_RUNS = 20

export interface LocalSourceOptions {
  project: string
  /** What the project's addresses start with, such as `/projects/shop`. Leave it out when the server has only one project. */
  address?: string
  projectDir: string
  /** Relative to the folder, or null when the project has none. */
  configFile: string | null
  blobs: BlobStore
  records: RecordStore
  /** How many of the newest runs to list. An older one still opens from a link to it. */
  mostRuns?: number
  /** Reads what git has checked out now, because that can change while the app is open. */
  readCheckout: (run: RunRecord) => Promise<Checkout>
  /** Reads what the project's runs let pass. Without this, it's what applies to every new project. */
  readChecks?: () => Promise<Checks>
  /** The person who uses this computer, from git. */
  me: Author | null
  /** Looks each time, because a Storybook can come or go while the app is open. */
  findStorybook: (run: Pick<RunRecord, "id" | "branch">) => Promise<RunStorybook>
  /** Leaves out people who can't approve anymore. Without this, everyone who once approved something still counts. */
  keepApprovers?: (approvers: readonly Approver[]) => Promise<readonly Approver[]>
  /**
   * Saves which of these runs ended with their pull request, before a search says how they stand. Returns whether that
   * changed any. Without this, the runs stay as they are saved.
   */
  correctRuns?: (runs: readonly RunSummary[]) => Promise<boolean>
  /** Without this, the only comments are the notes of reviews. */
  comments?: CommentStore
  /** Without this, a run has one reviewer. */
  reviewers?: ReviewerStore
  /** Finds runs for lists. Without this, each list reads the whole runs. */
  briefs?: BriefStore | undefined
}

interface ReviewerChange {
  /** Whom the run waits for afterwards. */
  next: readonly Asked[]
  save: () => Promise<void>
}

/** Shows and reviews saved runs. */
export function createLocalSource(options: LocalSourceOptions): ReviewSource {
  const { project, address, projectDir, blobs, records, mostRuns = MANY_RUNS, readCheckout, findStorybook } = options
  const { comments, correctRuns = async () => false, reviewers } = options
  const me: Person = options.me ? describePerson(options.me) : { id: "me", name: "You", email: null }
  const { find: findPicture, learnSizes } = createPictureFinder(blobs, address)

  const briefs =
    options.briefs ??
    briefsOf({
      findPicture,
      async list(limit, filter) {
        const runs = await records.listRuns(limit, filter)
        runs.forEach(learnSizes)

        return runs
      }
    })

  /** The newest runs of every story, without their results. */
  async function listBriefs(): Promise<readonly RunBrief[]> {
    const page = await briefs.find(mostRuns)
    const found = [...page.briefs]
    let { next } = page

    while (next !== null && found.length < mostRuns) {
      const further = await briefs.find(mostRuns - found.length, { before: next })
      found.push(...further.briefs)
      next = further.next
    }

    return found
  }

  /** The rest of the dashboard knows the person who is looking by another ID. */
  const toAccount = (id: string) => (id === me.id && reviewers ? reviewers.myId : id)

  /** The ID comes from a web address and can become part of a file path. */
  const isRunId = (id: string) => /^[\w-]+$/.test(id)

  const findRun = async (id: string) => {
    const run = isRunId(id) ? await records.loadRun(id) : null

    if (run) {
      learnSizes(run)
    }

    return run
  }

  const findRunToChange = async (id: string) => {
    const run = await findRun(id)

    if (!run) {
      throw new Error("This run isn’t on this computer any more.")
    }

    return run
  }

  /** Who can review each run, by its ID. It asks once for all of them. */
  async function readReviewing(runs: readonly Omit<ReviewedRun, "results">[]): Promise<ReadonlyMap<string, Reviewing>> {
    if (!reviewers || runs.length === 0) {
      return new Map()
    }

    const { myId, list } = reviewers
    const asked = await list(runs)

    return new Map(runs.map(({ id }) => [id, { myId, asked: asked.get(id) ?? [] }]))
  }

  /** The run as this person has to review it. */
  const showMine = (run: RunRecord) => (reviewers ? showOwnDecisions(run, reviewers.myId) : run)

  /** What this person decided themself. Null where a run only has one answer, which is then everyone's. */
  function findMine({ answers = [], review }: RunRecord): SavedRun["mine"] {
    // They reviewed it before several people could.
    const isOlder = answers.length === 0 && review !== null && review.reviewer?.email === options.me?.email

    return !reviewers || isOlder ? null : (answers.find(({ personId }) => personId === reviewers.myId)?.decisions ?? {})
  }

  const summarize = async (run: RunRecord, reviewing?: Reviewing) =>
    summarizeForReview(showMine(run), me, findPicture, reviewing ?? (await readReviewing([run])).get(run.id))

  async function describeStorybook(
    run: Pick<RunRecord, "id" | "branch">,
    startedRun?: StartedRun
  ): Promise<RunStorybook> {
    const storybook = await findStorybook(run)

    if (storybook.state !== "missing") {
      return storybook
    }

    const started = startedRun ?? (await records.started?.load(run.id))

    return started?.isUploadingStorybook && isRecent(started) ? { state: "uploading" } : storybook
  }

  async function loadStartedRun(id: string): Promise<RunDetails | null> {
    const run = isRunId(id) ? await records.started?.load(id) : null

    return run ? { ...describeStartedRun(run), storybook: await describeStorybook(run, run) } : null
  }

  async function summarizeAll(runs: readonly RunBrief[]): Promise<RunSummary[]> {
    const reviewing = await readReviewing(runs)

    return runs.map((run) => summarizeView(run, pickView(run, reviewers?.myId), me, reviewing.get(run.id)))
  }

  async function describeRuns(runs: readonly RunBrief[]) {
    const started = (await records.started?.list(MOST_STARTED_RUNS)) ?? []
    const finished = new Set(runs.map(({ id }) => id))
    const capturing = started.filter((run) => !finished.has(run.id) && isCapturing(run))
    const summaries: RunSummary[] = [...capturing.map(describeStartedRun), ...(await summarizeAll(runs))]

    const commits = new Map(runs.map((run) => [run.id, run.decisionCommits]))

    const replaced = findReplacedRuns(
      summaries.map((run) => ({ ...run, commit: run.commit.id, decisionCommits: commits.get(run.id) }))
    )

    return summaries.map((run) => (replaced.has(run.id) ? { ...run, outcome: "replaced" as const } : run))
  }

  /** Reads the run that shows the project as it is now. An approval that waits for someone else doesn't count yet. */
  async function loadMainRun(runs: readonly RunBrief[]): Promise<RunRecord | null> {
    const main = findMainRun(runs)
    const run = main ? await findRun(main.id) : null

    return run && toApprovedState(run)
  }

  const listWaitingIds = (runs: readonly RunBrief[]) => listWaitingRuns(runs).map(({ id }) => id)

  async function listAllComponents(runs: readonly RunBrief[], main: RunRecord | null) {
    if (!main) {
      return []
    }

    const [waiting, changeDates] = await Promise.all([
      briefs.listWaiting(listWaitingIds(runs)),
      briefs.findChangeDates(Object.keys(groupByComponent(main)))
    ])

    return listComponents(
      main,
      { inReview: new Set(waiting.map(({ componentId }) => componentId)), changeDates },
      findPicture
    )
  }

  /** The newest run of a branch that had started at this moment. */
  async function findNewestBefore(branch: string, end?: Date): Promise<RunBrief | null> {
    let before = end && createRunId(new Date(end.getTime() + 1))

    for (;;) {
      const { briefs: found, next } = await briefs.find(1, { branch, before })

      // It can pass a run of named stories.
      if (found[0] || next === null) {
        return found[0] ?? null
      }

      before = next
    }
  }

  /** How many issues were open at the end of each week. It looks further back than the list of runs. */
  async function countOpenByWeek() {
    const newest = await Promise.all(MAIN_BRANCHES.map((branch) => findNewestBefore(branch)))
    const branches = newest.flatMap((run) => (run ? [run.branch] : []))

    return countByWeek(new Date(), async (end) => {
      const found = await Promise.all(branches.map((branch) => findNewestBefore(branch, end)))

      return maxBy(compact(found), ({ startedAt }) => Date.parse(startedAt)) ?? null
    })
  }

  /** What a list of projects shows. It reads only one whole run. */
  async function describeProject() {
    const newest = await listBriefs()
    const [runs, main] = await Promise.all([describeRuns(newest), loadMainRun(newest)])
    const components = main ? await listComponents(main, NO_NEWS, findPicture) : []

    return describeOwnProject({ name: project, storyCount: countStories(main), runs, components })
  }

  /** Everything that a search can find. It reads only one whole run. */
  async function describeEverything() {
    const newest = await listBriefs()
    const main = await loadMainRun(newest)

    const [runs, components, waiting] = await Promise.all([
      describeRuns(newest),
      listAllComponents(newest, main),
      briefs.listWaitingStories(listWaitingIds(newest))
    ])

    return {
      runs,
      components,
      stories: describeStories(main, waiting, findPicture),
      own: describeOwnProject({ name: project, storyCount: countStories(main), runs, components })
    }
  }

  /** The newest run of the same branch, when it replaced this one. A run of named stories is only about those, so it stays. */
  async function findReplacement(run: RunRecord, outcome: RunOutcome): Promise<string | null> {
    if (!isUnanswered({ outcome }) || run.onlyStories) {
      return null
    }

    let before: string | undefined

    for (;;) {
      const { briefs: newer, next } = await briefs.find(NEWER_AT_ONCE, { branch: run.branch, after: run.id, before })

      const others = newer.map(({ id, branch, commit, startedAt }) => ({
        id,
        branch,
        commit,
        startedAt,
        outcome: "unchanged" as const
      }))

      const found = findReplacedRuns([{ ...run, outcome }, ...others]).get(run.id)

      // The newest ones can all come from decisions about this run, and those don't replace it.
      if (found !== undefined || next === null) {
        return found ?? null
      }

      before = next
    }
  }

  async function loadRun(id: string): Promise<RunDetails | null> {
    const run = await findRun(id)

    if (!run) {
      return loadStartedRun(id)
    }

    const reviewing = (await readReviewing([run])).get(run.id)

    const [details, storybook] = await Promise.all([
      describeRun(showMine(run), me, findPicture, reviewing),
      describeStorybook(run)
    ])

    const replacedBy = await findReplacement(run, details.outcome)

    return { ...details, ...(replacedBy && { outcome: "replaced" }), replacedBy, storybook }
  }

  /** A page can be older than the newest run, or than the end of the pull request, so it can still offer decisions. */
  async function refuseOutdated(run: RunRecord, outcome: RunOutcome) {
    const id = await findReplacement(run, outcome)
    const newest = id && (await findRun(id))

    if (newest) {
      throw new ReplacedRunError(titleOf(newest))
    }

    if (run.isClosed) {
      throw new ClosedRunError()
    }
  }

  /** The notes of a run's reviews, the oldest first. */
  async function listNotes(run: RunRecord): Promise<readonly Conversation[]> {
    const early = (run.earlyApprovals ?? []).flatMap((approval, index) =>
      describeReviewNote(approval, { id: `approval-${index + 1}`, me, verdict: "approved" })
    )

    const { answers = [], review } = run

    const answered = answers.flatMap((answer) =>
      describeReviewNote(answer, { id: `review-${answer.personId}`, me, verdict: answer.verdict })
    )

    // The review of a run with answers is one of them.
    if (!review || answers.some(({ submittedAt }) => submittedAt === review.submittedAt)) {
      return [...early, ...answered]
    }

    const { outcome } = await summarize(run)
    const verdict = outcome === "rejected" ? "rejected" : "approved"

    return [...early, ...describeReviewNote(review, { id: "review", me, verdict }), ...answered]
  }

  async function readPanel(run: RunRecord): Promise<Panel | null> {
    const reviewing = (await readReviewing([run])).get(run.id)

    return reviewing ? { personId: reviewing.myId, asked: reviewing.asked } : null
  }

  const listComments = async (run: RunRecord) => (await comments?.list(await discuss(run))) ?? []

  /**
   * Saves a change that isn't an approval. It can still be all that a run waited for, and is then refused while a comment
   * blocks the run.
   */
  async function changeUnlessBlocked(run: RunRecord, change: (store: RecordStore) => Promise<RunRecord>) {
    const isBlocked = (await listComments(run)).some(isBlockingNow)

    if (isBlocked && !summarizeRun(run).passed && summarizeRun(await rehearse(records, run, change)).passed) {
      throw new DecisionRefusedError(BLOCKED)
    }

    await change(records)
  }

  /** Changes who reviews a run. When it waited only for someone who doesn't have to answer anymore, its approvals count now. */
  async function changeReviewers(
    runId: string,
    change: (run: RunRecord, asked: readonly AskedReviewer[], store: ReviewerStore) => Promise<ReviewerChange>
  ) {
    if (!reviewers) {
      return notImplemented("reviewers")
    }

    const run = await findRunToChange(runId)
    const { outcome } = await summarize(run)
    await refuseOutdated(run, outcome)

    if (outcome !== "review") {
      throw new DecisionRefusedError("Nobody has to review this run anymore, so its reviewers stay as they are.")
    }

    const asked = (await reviewers.list([run])).get(run.id) ?? []
    const { next, save } = await change(run, asked, reviewers)
    const settled = settle(run, next)

    if (settled === "approved") {
      await reviewers.checkApprover()
    }

    // This can be refused, and the run then still waits for the same people.
    if (settled !== "waiting") {
      const checkout = await readCheckout(run)
      await changeUnlessBlocked(run, (store) => saveSettled(store, run, checkout, next))
    }

    await save()
  }

  async function discuss(run: RunRecord): Promise<DiscussedRun> {
    const describe = once(() => describeRun(run, me, findPicture))
    const findChange = async (changeId: string) => (await describe()).changes.find(({ id }) => id === changeId)

    return {
      record: run,
      notes: await listNotes(run),
      async findShot({ changeId, shotId }) {
        return (await findChange(changeId))?.shots.find(({ id }) => id === shotId) ?? null
      },
      async nameStory({ changeId }) {
        const change = await findChange(changeId)

        return change ? `${change.title} ${change.subtitle}` : null
      }
    }
  }

  async function openComments(runId: string) {
    if (!comments) {
      return notImplemented("comments")
    }

    return { comments, run: await discuss(await findRunToChange(runId)) }
  }

  return {
    async listProjects(text) {
      const projects = findProjects([await describeProject()], text)

      return [{ id: "local", name: null, canCreate: true, teams: [], projects }]
    },
    // There are no teams on someone's own computer.
    loadTeamProjects: async () => null,
    loadNewOrganizationOptions: async () => notImplemented("newOrganizations"),
    createOrganization: async () => notImplemented("newOrganizations"),
    joinOrganization: async () => notImplemented("joiningOrganizations"),
    loadOrganization: async () => notImplemented("organizationSettings"),
    updateOrganization: async () => notImplemented("organizationSettings"),
    addDomain: async () => notImplemented("organizationSettings"),
    checkDomain: async () => notImplemented("organizationSettings"),
    removeDomain: async () => notImplemented("organizationSettings"),
    listOrganizationProjects: async () => notImplemented("organizationTeams"),
    listOrganizationTeams: async () => notImplemented("organizationTeams"),
    loadOrganizationTeam: async () => notImplemented("organizationTeams"),
    createTeam: async () => notImplemented("organizationTeams"),
    renameTeam: async () => notImplemented("organizationTeams"),
    deleteTeam: async () => notImplemented("organizationTeams"),
    addTeamPeople: async () => notImplemented("organizationTeams"),
    removeTeamPerson: async () => notImplemented("organizationTeams"),
    addTeamProjects: async () => notImplemented("organizationTeams"),
    setTeamApproval: async () => notImplemented("organizationTeams"),
    removeTeamProject: async () => notImplemented("organizationTeams"),
    listOrganizationPeople: async () => notImplemented("organizationPeople"),
    invitePeople: async () => notImplemented("invitations"),
    sendInvitationAgain: async () => notImplemented("invitations"),
    changeOrganizationPerson: async () => notImplemented("organizationPeople"),
    removeOrganizationPerson: async () => notImplemented("organizationPeople"),
    acceptInvitation: async () => notImplemented("joiningOrganizations"),
    loadNewProjectOptions: async () => notImplemented("newProjects"),
    listRepositories: async () => notImplemented("newProjects"),
    findStorybooks: async () => notImplemented("newProjects"),
    listFolders: async () => notImplemented("newProjects"),
    createProject: async () => notImplemented("newProjects"),
    loadProjectSetup: async () => notImplemented("newProjects"),
    loadFirstRun: async () => notImplemented("newProjects"),
    openSetupPullRequest: async () => notImplemented("newProjects"),
    loadProjectUsage: async () => notImplemented("newProjects"),
    deleteProject: async () => notImplemented("newProjects"),
    checkCaptureService: async () => notImplemented("newProjects"),
    // There is no main branch on a server to protect, and nobody to invite.
    loadLastSteps: async () => null,
    // Whoever has the files can approve.
    loadReviewAccess: async () => ({ repository: null, folder: null, refusal: null }),
    // A server with several projects sends the question to the right one before it gets here.
    loadAccessTo: async () => null,
    // The config and the folder on this computer say all of it.
    loadProjectDetails: async () => notImplemented("projectDetails"),
    updateProject: async () => notImplemented("projectDetails"),
    async loadProject() {
      const run = await loadMainRun(await listBriefs())
      const results = run?.results.filter(({ outcome }) => outcome.status !== "removed") ?? []

      return {
        name: project,
        me,
        storyCount: countStories(run),
        screenshotCount: results.length,
        componentCount: new Set(results.map((result) => describeStory(result).id)).size,
        modes: run ? await describeProjectModes(run, findPicture) : [],
        folder: path.resolve(projectDir),
        configFile: options.configFile,
        mainRunId: run?.id ?? null,
        storybook: run ? await describeStorybook(run) : { state: "missing" }
      }
    },
    async loadSearchable() {
      const { runs, components, stories, own } = await describeEverything()

      return {
        projects: [{ project: own, teams: [], organization: null }],
        teams: [],
        runs,
        components,
        ...stories
      }
    },
    listRuns: async () => describeRuns(await listBriefs()),
    loadRun,
    async findRuns(search) {
      const newest = new Map<string, Promise<RunBrief | undefined>>()

      const findNewest = async (branch: string) => (await briefs.find(1, { branch })).briefs[0]

      /** A search can go back further than the list of runs, so the branch says which run is its newest. */
      async function correctOutcome(summary: RunSummary): Promise<RunSummary> {
        if (!isUnanswered(summary)) {
          return summary
        }

        const finding = newest.get(summary.branch) ?? findNewest(summary.branch)
        newest.set(summary.branch, finding)
        const other = await finding
        const isReplaced = other !== undefined && other.id !== summary.id && other.startedAt > summary.startedAt

        return isReplaced ? { ...summary, outcome: "replaced" } : summary
      }

      const read = new Set<string>()

      const found = await findRuns(search, {
        find: briefs.find,
        async describe(runs) {
          runs.forEach(({ id }) => read.add(id))

          return Promise.all((await summarizeAll(runs)).map(correctOutcome))
        },
        correct: correctRuns
      })

      const isWanted = search.before === undefined && (search.states?.includes("capturing") ?? true)
      const started = isWanted ? ((await records.started?.list(MOST_STARTED_RUNS)) ?? []) : []

      const capturing = await filterAsync(
        started.filter((run) => !read.has(run.id) && isCapturing(run) && matches(run, search)),
        async ({ id }) => (await records.loadRun(id)) === null
      )

      return { ...found, runs: [...capturing.map(describeStartedRun), ...found.runs] }
    },
    async loadSavedRun(id) {
      const [details, run] = await Promise.all([loadRun(id), findRun(id)])

      return (
        details && {
          // Who said what is in the list of reviewers. The rest is only for taking an answer back.
          run: run && omit(showMine(run), ["answers", "beforeReview"]),
          mine: run && findMine(run),
          outcome: details.outcome,
          replacedBy: details.replacedBy,
          reviewers: details.reviewers
        }
      )
    },
    async listComponents() {
      const newest = await listBriefs()

      return listAllComponents(newest, await loadMainRun(newest))
    },
    async loadComponent(id) {
      const newest = await listBriefs()

      const [main, waiting, changeDates, approved] = await Promise.all([
        loadMainRun(newest),
        briefs.listWaiting(listWaitingIds(newest)),
        briefs.findChangeDates([id]),
        briefs.listApproved(id, MOST_VERSIONS)
      ])

      const open = waiting.find(({ componentId }) => componentId === id)

      return (
        main &&
        describeComponent(
          main,
          id,
          {
            openChange: open ? pick(open, ["runId", "changeId"]) : null,
            changedAt: changeDates.get(id) ?? null,
            approved
          },
          findPicture
        )
      )
    },
    async loadAccessibility() {
      const newest = await listBriefs()
      const main = await loadMainRun(newest)

      if (!main) {
        return { problems: [], featuredIssueIds: [], openByWeek: [], stopped: null }
      }

      const [problems, openByWeek] = await Promise.all([describeProblems(main, findPicture), countOpenByWeek()])
      const holding = listWaitingRuns(newest).find(({ stopped }) => stopped)

      return {
        problems,
        featuredIssueIds: pickFeatured(problems),
        openByWeek,
        stopped: holding?.stopped ? { ...holding.stopped, runId: holding.id, runTitle: titleOf(holding) } : null
      }
    },
    listTeam: async () => notImplemented("team"),
    async listApprovers() {
      const approvals = (await listBriefs()).flatMap((run) => run.approvals)
      const approvers = listPastApprovers(approvals, me)
      const current = (await options.keepApprovers?.(approvers)) ?? approvers

      return current.slice(0, MOST_APPROVERS)
    },
    async listConversations(runId) {
      const run = await findRun(runId)

      if (!run) {
        return []
      }

      return comments
        ? orderBy(await comments.list(await discuss(run)), [({ messages }) => messages[0]?.createdAt], ["desc"])
        : listNotes(run)
    },
    async startConversation(runId, conversation) {
      const { comments: store, run } = await openComments(runId)

      // Nothing sends emails yet.
      return { conversationId: await store.start(run, conversation), isEmailed: false }
    },
    async updateConversation(runId, conversationId, change) {
      const { comments: store, run } = await openComments(runId)
      await store.update(run, conversationId, change)
    },
    async addMessage(runId, conversationId, message) {
      const { comments: store, run } = await openComments(runId)
      await store.addMessage(run, conversationId, message)
    },
    async updateMessage(runId, conversationId, messageId, change) {
      const { comments: store, run } = await openComments(runId)
      await store.updateMessage(run, conversationId, messageId, change)
    },
    findPeople: async () => notImplemented("people"),
    loadPerson: async () => notImplemented("people"),
    loadGroup: async () => notImplemented("people"),
    listNotices: async () => notImplemented("notifications"),
    countUnreadNotices: async () => notImplemented("notifications"),
    markNoticesRead: async () => notImplemented("notifications"),
    async readPicture(id) {
      // The ID comes from a web address and becomes part of a file path.
      return HASH.test(id) ? readBlob(blobs, id) : null
    },
    async readPreview(id) {
      return HASH.test(id) ? ((await blobs.previews?.read(id)) ?? null) : null
    },
    async submitReview(runId, submission) {
      const run = await findRunToChange(runId)
      const { outcome } = await summarize(run)
      // Someone else can have answered since the page opened, and a second answer would be just as outdated.
      await refuseOutdated(run, outcome === "unchanged" ? outcome : "review")
      refuseHeldUp(submission, await listComments(run))

      const review = {
        reviewer: options.me,
        submittedAt: new Date().toISOString(),
        note: submission.note || keptNote(run, { me: options.me, myId: reviewers?.myId })
      }

      // Looks for each approved picture itself, because one that a run has the size of can be gone by now.
      const own = reviewers ? viewRunAs(run, reviewers.myId) : run
      const decisions = await toDecisions(own, submission, createPictureFinder(blobs, address).find)
      const [checkout, panel] = await Promise.all([readCheckout(run), readPanel(run)])
      const isWaited = panel?.asked.some(({ isOptional, personId }) => !isOptional && personId !== panel.personId)

      // Next to an answer that counts, what this person approves has to wait like everything else.
      const hasAnswers = run.answers?.some(({ isOpinion, personId }) => !isOpinion || personId === panel?.personId)

      if (!isWaited && !hasAnswers && leavesOpen(run, submission, decisions)) {
        await saveDecisions(records, run, decisions, checkout, review)
      } else if (panel) {
        await saveAnswer(records, run, decisions, review, checkout, panel)
      } else {
        await saveReview(records, run, decisions, review, checkout)
      }
    },
    async withdrawReview(runId) {
      const run = await findRunToChange(runId)
      // Without its review, the run would wait again. So the same runs replace it as before the review.
      await refuseOutdated(run, "review")
      const [checkout, panel] = await Promise.all([readCheckout(run), readPanel(run)])

      // Before several people could review a run, it only had one review.
      await changeUnlessBlocked(run, (store) =>
        panel && run.answers
          ? takeAnswerBack(store, run, checkout, panel)
          : takeReviewBack(store, run, options.me, checkout)
      )
    },
    findBranches: async () => notImplemented("startRun"),
    startRun: async () => notImplemented("startRun"),
    openStartPullRequest: async () => notImplemented("startRun"),
    runAgain: async () => notImplemented("runAgain"),
    async setReviewers(runId, choice) {
      const { isOptional } = choice
      const personIds = uniq(choice.personIds.map(toAccount))

      await changeReviewers(runId, async (run, asked, store) => {
        // The first one who can't review decides what the message says.
        for (const personId of personIds) {
          await store.check(personId)
        }

        const others = asked.filter(({ personId }) => !personIds.includes(personId))

        return {
          next: [...others, ...personIds.map((personId) => ({ personId, isOptional }))],
          save: () => store.save(run, { personIds, isOptional })
        }
      })
    },
    async removeReviewers(runId, ids) {
      const personIds = uniq(ids.map(toAccount))

      await changeReviewers(runId, async (run, asked, store) => {
        for (const personId of personIds) {
          const person = asked.find((candidate) => candidate.personId === personId)
          const answer = run.answers?.find((candidate) => candidate.personId === personId)

          if (answer && answer.verdict !== null) {
            const name = person?.name ?? "This person"
            throw new DecisionRefusedError(`${name} has reviewed this run already, so they stay in its list.`)
          }

          if (!person) {
            throw new DecisionRefusedError("Nobody asked this person to review this run.")
          }
        }

        return {
          next: asked.filter(({ personId }) => !personIds.includes(personId)),
          save: () => store.remove(run, personIds)
        }
      })
    },
    remindReviewer: async () => notImplemented("reviewers"),
    async setFlaky(runId, storyIds, isFlaky) {
      const run = await findRunToChange(runId)
      const { outcome } = await summarize(run)
      await refuseOutdated(run, outcome)
      const known = new Set(run.results.map(({ storyId }) => storyId))
      const unknown = storyIds.find((id) => !known.has(id))

      if (unknown !== undefined) {
        throw new DecisionRefusedError(`This run has no story called ${unknown}.`)
      }

      const [checkout, panel] = await Promise.all([readCheckout(run), readPanel(run)])

      await changeUnlessBlocked(run, (store) =>
        panel
          ? saveSharedFlakyMark(store, run, { storyIds, isFlaky }, checkout, panel.asked)
          : saveFlakyMark(store, run, { storyIds, isFlaky }, checkout)
      )
    },
    invite: async () => notImplemented("invitations"),
    async loadChecks() {
      const settings = await options.readChecks?.()

      return { settings: settings ?? DEFAULT_CHECKS, repository: null, proposal: null, refusal: null }
    },
    openChecksPullRequest: async () => notImplemented("projectSettings"),
    loadEmailSettings: async () => notImplemented("emails"),
    saveEmailSettings: async () => notImplemented("emails"),
    loadReviewSettings: async () => notImplemented("reviewRules"),
    updateReviewSettings: async () => notImplemented("reviewRules"),
    addReviewRule: async () => notImplemented("reviewRules"),
    updateReviewRule: async () => notImplemented("reviewRules"),
    removeReviewRule: async () => notImplemented("reviewRules")
  }
}

const BLOCKED = "A comment blocks this approval. Resolve it first."

const isBlockingNow = ({ isBlocking, resolved }: Conversation) => isBlocking && !resolved

/**
 * Refuses an approval while a comment blocks it. Whoever rejects something doesn't have to wait for answers, but can't
 * approve the picture of such a comment along with it.
 */
function refuseHeldUp({ verdicts }: ReviewSubmission, conversations: readonly Conversation[]) {
  const isRejecting = Object.values(verdicts).some((byMode) => Object.values(byMode).includes("rejected"))

  const isHeldUp = conversations
    .filter(isBlockingNow)
    .some(({ place }) => !isRejecting || (place !== null && verdicts[place.changeId]?.[place.shotId] === "approved"))

  if (isHeldUp) {
    throw new DecisionRefusedError(BLOCKED)
  }
}

/**
 * Whether the first pictures of a project are approved while something in the run still needs work. That isn't the answer to
 * the run yet, and it doesn't hold back the pictures.
 */
function leavesOpen(run: RunRecord, { verdicts }: ReviewSubmission, decisions: readonly ReviewDecision[]): boolean {
  const hasRejected = Object.values(verdicts).some((byMode) => Object.values(byMode).includes("rejected"))

  return isFirstRun(run) && !hasRejected && !applyDecisions(run, decisions).run.results.every(passes)
}

/** One person can answer in several steps. What they said about a rejected story then stays, until they say something else. */
function keptNote(run: RunRecord, { me, myId }: { me: Author | null; myId: string | undefined }): string {
  const mine = run.answers?.find(({ personId }) => personId === myId)

  if (mine) {
    return mine.verdict === "approved" ? "" : mine.note
  }

  const isOwn = me !== null && run.review?.reviewer?.email === me.email

  return isOwn && run.review && holdsBackApprovals(run) ? run.review.note : ""
}

function countStories(run: RunRecord | null): number {
  const present = run?.results.filter(({ outcome }) => outcome.status !== "removed") ?? []

  return new Set(present.map(({ storyId }) => storyId)).size
}
